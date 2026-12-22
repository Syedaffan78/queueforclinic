import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import { NextRequest } from 'next/server';
import { todayKey } from './domain';

const read = (f: string) => fs.readFileSync(f, 'utf8');

// --- mocks ---------------------------------------------------------------
const resendSend = vi.fn(async (..._args: unknown[]) => ({ data: { id: 'mock-id' }, error: null }));
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: (...args: unknown[]) => resendSend(...(args as [])) };
  },
}));

const rateLimit = vi.fn(async () => ({ ok: true, remaining: 49, retryAfterSec: 0 }));
vi.mock('@/lib/rate-limit', () => ({
  checkSharedRateLimit: (...args: unknown[]) => rateLimit(...(args as [])),
  getClientIp: () => '203.0.113.7',
}));

const clinicFindUniqueOrThrow = vi.fn(async () => ({
  timezone: 'Asia/Kolkata',
  doctorStatusOptions: null,
}));
const invoiceFindUnique = vi.fn(async () => ({ clinicId: 'clinic-1' }));
const txQueueTokenFindFirst = vi.fn();
const txInvoiceUpdate = vi.fn();
const txAuditCreate = vi.fn(async (..._args: unknown[]) => ({}));
vi.mock('@/lib/db', () => ({
  acquireTxLock: vi.fn(async () => undefined),
  db: {
    clinic: { findUniqueOrThrow: (...a: unknown[]) => clinicFindUniqueOrThrow(...(a as [])) },
    doctor: { findFirst: vi.fn(async () => null) },
    invoice: { findUnique: (...a: unknown[]) => invoiceFindUnique(...(a as [])) },
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        queueToken: { findFirst: (...a: unknown[]) => txQueueTokenFindFirst(...(a as [])) },
        invoice: {
          findFirst: vi.fn(async () => null),
          update: (...a: unknown[]) => txInvoiceUpdate(...(a as [])),
        },
        auditLog: { create: (...a: unknown[]) => txAuditCreate(...(a as [])) },
      }),
  },
}));

vi.mock('@/lib/guard', () => ({
  requireTenantSession: vi.fn(async () => ({
    clinicId: 'clinic-1',
    user: { id: 'user-1', role: 'RECEPTIONIST' },
  })),
  requireReportsPlan: vi.fn(async () => undefined),
  requireDoctor: vi.fn(() => undefined),
}));

const generatePdf = vi.fn();
vi.mock('@/lib/invoice-service', () => ({
  generateInvoicePdfById: (...a: unknown[]) => generatePdf(...(a as [])),
}));
vi.mock('@/lib/whatsapp', () => ({
  verifyInvoicePublicAccess: () => true,
  buildBookingWhatsAppPayload: vi.fn(),
  dispatchWhatsAppBookingConfirmation: vi.fn(),
  isWhatsAppCloudConfigured: () => false,
  resolvePublicBaseUrl: () => 'https://queueforclinic.tasweekind.com',
}));
vi.mock('@/lib/http', async () => {
  const { NextResponse } = await import('next/server');
  return { apiError: () => NextResponse.json({ error: 'Internal server error' }, { status: 500 }) };
});

import { PATCH as queuePATCH } from '@/app/api/queue/route';
import { POST as contactPOST } from '@/app/api/contact/route';
import { GET as pdfGET } from '@/app/api/billing/[invoiceId]/pdf/route';
import { sendPasswordCodeEmail, sendWelcomeEmail } from './email';
import { sendRenewalReminderEmail } from './renewal-email';

const FROM = 'QueueForClinic <hello@tasweekind.com>';

beforeEach(() => {
  vi.clearAllMocks();
  rateLimit.mockResolvedValue({ ok: true, remaining: 49, retryAfterSec: 0 });
  resendSend.mockResolvedValue({ data: { id: 'mock-id' }, error: null });
  process.env.RESEND_API_KEY = 'test-key';
  delete process.env.RESEND_FROM_EMAIL;
});

describe('security: MARK_PAID / UNDO_PAID today only + audit of erased values', () => {
  it('UNDO_PAID lookup is scoped to today dateKey and audit keeps previous method/UTR/paidAt', async () => {
    const paidAt = new Date('2026-12-23T05:00:00.000Z');
    txQueueTokenFindFirst.mockResolvedValue({
      id: 'token-1',
      invoice: {
        id: 'inv-1',
        status: 'PAID',
        paymentMethod: 'UPI',
        paymentRef: 'UTR123456789',
        paidAt,
      },
    });
    txInvoiceUpdate.mockResolvedValue({
      id: 'inv-1',
      status: 'UNPAID',
      paymentMethod: null,
      paymentRef: '',
    });

    const res = await queuePATCH(
      new NextRequest('http://localhost/api/queue', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'UNDO_PAID', tokenId: 'token-1' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res.status).toBe(200);

    const where = (txQueueTokenFindFirst.mock.calls[0][0] as { where: Record<string, unknown> }).where;
    expect(where.dateKey).toBe(todayKey('Asia/Kolkata'));
    expect(where.clinicId).toBe('clinic-1');

    const audit = (txAuditCreate.mock.calls[0][0] as { data: { metadata: Record<string, unknown> } }).data;
    expect(audit.metadata.previous).toEqual({
      status: 'PAID',
      paymentMethod: 'UPI',
      paymentRef: 'UTR123456789',
      paidAt: paidAt.toISOString(),
    });
  });

  it('past-day token (not found under today dateKey) cannot be flipped', async () => {
    txQueueTokenFindFirst.mockResolvedValue(null);
    const res = await queuePATCH(
      new NextRequest('http://localhost/api/queue', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'MARK_PAID', tokenId: 'old-token', paymentMethod: 'CASH' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res.status).toBe(404);
    expect(txInvoiceUpdate).not.toHaveBeenCalled();
  });
});

describe('contact: global cap + CRLF-safe subject', () => {
  const post = (clinic: string) =>
    contactPOST(
      new NextRequest('http://localhost/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name: 'Test Person', clinic, phone: '9876543210', message: 'hi' }),
        headers: { 'content-type': 'application/json' },
      })
    );

  it('checks per-IP 5/hr and global 50/day, strips CRLF from subject clinic', async () => {
    const res = await post('Evil Clinic\r\nBcc: victim@example.com');
    expect(res.status).toBe(201);
    expect(rateLimit).toHaveBeenCalledWith('contact:203.0.113.7', 5, 60 * 60_000);
    expect(rateLimit).toHaveBeenCalledWith('contact:global', 50, 24 * 60 * 60_000);
    const sent = resendSend.mock.calls[0][0] as { from: string; subject: string };
    expect(sent.from).toBe(FROM);
    expect(sent.subject).not.toMatch(/[\r\n]/);
    expect(sent.subject).toContain('Evil Clinic Bcc: victim@example.com');
  });

  it('invalid submission => 400 and burns no rate-limit allowance', async () => {
    const res = await contactPOST(
      new NextRequest('http://localhost/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name: 'x', clinic: '', phone: '123', message: 'junk' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res.status).toBe(400);
    expect(rateLimit).not.toHaveBeenCalled();
    expect(resendSend).not.toHaveBeenCalled();
  });

  it('global cap hit => 429 and no email sent', async () => {
    rateLimit
      .mockResolvedValueOnce({ ok: true, remaining: 4, retryAfterSec: 0 })
      .mockResolvedValueOnce({ ok: false, remaining: 0, retryAfterSec: 3600 });
    const res = await post('Good Clinic');
    expect(res.status).toBe(429);
    expect(resendSend).not.toHaveBeenCalled();
  });
});

describe('invoice PDF route: exact bytes from a pooled Buffer', () => {
  it('GET returns only the PDF bytes, no pool junk before %PDF', async () => {
    const pdfBytes = Buffer.from('%PDF-1.3\nfake-invoice-body\n%%EOF');
    const pool = Buffer.alloc(8192, 0x58); // 'X' junk
    pdfBytes.copy(pool, 1024);
    const pooled = pool.subarray(1024, 1024 + pdfBytes.length);
    generatePdf.mockResolvedValue({ invoiceNo: 'INV-1', buffer: pooled });

    const res = await pdfGET(new NextRequest('http://localhost/api/billing/inv-1/pdf?sig=x'), {
      params: Promise.resolve({ invoiceId: 'inv-1' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    const body = Buffer.from(await res.arrayBuffer());
    expect(body.equals(pdfBytes)).toBe(true);
    expect(body.subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('email sender: all four paths default to verified hello@tasweekind.com', () => {
  it('welcome + OTP use hello@ sender when RESEND_FROM_EMAIL unset', async () => {
    await sendWelcomeEmail({
      to: 'doc@example.com',
      recipientName: 'Dr Test',
      role: 'DOCTOR',
      hospitalName: 'Test Clinic',
      hospitalSlug: 'test-clinic',
      loginUrl: 'https://queueforclinic.tasweekind.com/login/test-clinic',
    });
    await sendPasswordCodeEmail({ to: 'doc@example.com', recipientName: 'Dr Test', code: '123456' });
    expect(resendSend).toHaveBeenCalledTimes(2);
    for (const call of resendSend.mock.calls) {
      expect((call[0] as { from: string }).from).toBe(FROM);
    }
  });

  it('renewal reminder uses hello@ sender when RESEND_FROM_EMAIL unset', async () => {
    const send = vi.fn(async (_msg: { from: string }) => ({ id: 'mock-id' }));
    const now = Date.now();
    const res = await sendRenewalReminderEmail(
      {
        to: 'clinic@example.com',
        recipientName: 'Dr Test',
        clinicName: 'Test Clinic',
        plan: 'BASIC',
        clinic: { status: 'ACTIVE', renewsAt: new Date(now + 3 * 86_400_000), graceDays: 3 },
      } as never,
      { env: { RENEWAL_REMINDER_EMAIL_ENABLED: 'true' }, nowMs: now, send }
    );
    expect(res.sent).toBe(true);
    expect(send.mock.calls[0][0].from).toBe(FROM);
  });

  it('no onboarding@resend.dev sender anywhere in src', () => {
    for (const f of ['src/lib/email.ts', 'src/lib/renewal-email.ts', 'src/app/api/contact/route.ts']) {
      expect(read(f)).not.toContain("|| 'QueueForClinic <onboarding@resend.dev>'");
      expect(read(f)).toContain(FROM);
    }
  });
});

describe('migrations run before production code', () => {
  it('build:prod migrates, preview build does not, vercel.json gates on production', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['build:prod']).toBe('prisma generate && prisma migrate deploy && next build');
    expect(pkg.scripts.build).not.toContain('migrate');
    const vercel = JSON.parse(read('vercel.json')) as { buildCommand: string };
    expect(vercel.buildCommand).toContain('VERCEL_ENV');
    expect(vercel.buildCommand).toContain('build:prod');
  });

  it('both 20261223 migrations exist and are additive/data-safe', () => {
    const a = read('prisma/migrations/20261223_doctor_status_options/migration.sql');
    expect(a).toContain('ADD COLUMN IF NOT EXISTS "doctorStatusOptions"');
    expect(a.replace(/--.*$/gm, '')).not.toMatch(/\b(DROP|DELETE)\b/i);
    const b = read('prisma/migrations/20261223_clear_reception_doctor_only_permissions/migration.sql');
    expect(b).toContain('UPDATE "RolePermission"');
    expect(b.replace(/--.*$/gm, '')).not.toMatch(/\b(DROP|DELETE)\b/i);
  });
});
