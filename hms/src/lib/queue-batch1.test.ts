import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchWhatsAppBookingConfirmation } from './whatsapp';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const route = () => read('../app/api/queue/route.ts');
const section = (src: string, from: string, to: string) =>
  src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('batch1 queue server fixes', () => {
  it('whatsapp dedupe key separates doctor and shift, still dedupes identical', async () => {
    const prev = {
      token: process.env.WHATSAPP_TOKEN,
      phone: process.env.WHATSAPP_PHONE_ID,
      template: process.env.WHATSAPP_TEMPLATE_NAME,
    };
    process.env.WHATSAPP_TOKEN = 'test-token';
    process.env.WHATSAPP_PHONE_ID = '123';
    delete process.env.WHATSAPP_TEMPLATE_NAME;
    const fetchMock = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const base = {
      clinicName: 'Batch1 Clinic',
      clinicSlug: `batch1-${Date.now()}`,
      countryCode: '91',
      patientName: 'Aarav',
      patientPhone: '9845011223',
      doctorName: 'Dr One',
      doctorId: 'doc-1',
      tokenNumber: 5,
      shift: 'Morning',
      dateKey: '2026-12-21',
      baseUrl: 'https://opd.example.com',
    };
    try {
      expect((await dispatchWhatsAppBookingConfirmation(base)).autoSent).toBe(true);
      // Identical dispatch within window: deduped.
      expect((await dispatchWhatsAppBookingConfirmation(base)).autoSent).toBe(false);
      // Same phone/date/token, different doctor: not a duplicate.
      expect(
        (await dispatchWhatsAppBookingConfirmation({ ...base, doctorId: 'doc-2' })).autoSent
      ).toBe(true);
      // Same phone/date/token/doctor, different shift: not a duplicate.
      expect(
        (await dispatchWhatsAppBookingConfirmation({ ...base, shift: 'Evening' })).autoSent
      ).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      if (prev.token === undefined) delete process.env.WHATSAPP_TOKEN;
      else process.env.WHATSAPP_TOKEN = prev.token;
      if (prev.phone === undefined) delete process.env.WHATSAPP_PHONE_ID;
      else process.env.WHATSAPP_PHONE_ID = prev.phone;
      if (prev.template === undefined) delete process.env.WHATSAPP_TEMPLATE_NAME;
      else process.env.WHATSAPP_TEMPLATE_NAME = prev.template;
    }
  });

  it('daily cap counts cancelled tokens too (tokens issued)', () => {
    const queue = read('./queue.ts');
    const todayCount = queue.split('\n').find((l) => l.includes('"todayCount"')) ?? '';
    expect(todayCount).toContain('COUNT(*)');
    expect(todayCount).not.toContain('CANCELLED');
  });

  it('CALL_NEXT/HOLD guard expectedServingId and never finish serving with no next', () => {
    const src = route();
    expect(src).toContain('expectedServingId: z.string().nullable().optional()');
    const callNext = section(src, "'DONE_AND_CALL_NEXT') && d.doctorId", "'HOLD_AND_CALL_NEXT'");
    const hold = section(src, "'HOLD_AND_CALL_NEXT' && d.doctorId", "'CALL_SPECIFIC'");
    for (const [block, finish] of [
      [callNext, "status: 'DONE', doneAt"],
      [hold, "status: 'SKIPPED'"],
    ] as const) {
      expect(block).toContain('d.expectedServingId !== undefined');
      expect(block).toContain('(current?.id ?? null) !== d.expectedServingId');
      expect(block).toContain('status: 409');
      // Guard precedes finishing the current serving.
      expect(block.indexOf('expectedServingId !== undefined')).toBeLessThan(block.indexOf(finish));
    }
    expect(callNext.indexOf('if (!next)')).toBeLessThan(callNext.indexOf("status: 'DONE', doneAt"));
    expect(callNext).toContain('serving: current');
    // Hold always skips current token and returns serving: null when no next patient.
    expect(hold.indexOf("status: 'SKIPPED'")).toBeLessThan(hold.indexOf('if (!next)'));
    expect(hold).toContain('heldCount: held.count, serving: null');
  });

  it('CALL_SPECIFIC re-checks + conditionally claims in tx before touching others', () => {
    const block = section(route(), "'CALL_SPECIFIC' && d.tokenId", 'const doctorScopeWhere');
    expect(block).toContain('assertDoctorOwns(target.doctorId');
    expect(block).toContain('fresh.dateKey !== dateKey');
    expect(block).toContain("status: { in: ['WAITING', 'SKIPPED'] }");
    expect(block).toContain('claimed.count === 0');
    expect(block).toContain('status: 409');
    const claimAt = block.indexOf('const claimed');
    expect(claimAt).toBeGreaterThan(-1);
    expect(claimAt).toBeLessThan(block.indexOf("status: 'SKIPPED'"));
    expect(claimAt).toBeLessThan(block.indexOf('tokenNumber: { lt: fresh.tokenNumber }'));
    expect(block).toContain('id: { not: target.id }');
  });

  it('CANCEL voids invoice atomically in the same transaction', () => {
    const block = section(route(), "'CANCEL' && d.tokenId", "return NextResponse.json({ error: 'Invalid queue action' }");
    expect(block).toContain('db.$transaction');
    expect(block).toContain("status: { in: ['WAITING', 'SKIPPED'] }");
    expect(block).toContain("data: { status: 'CANCELLED' }");
    expect(block).toContain('tx.invoice.updateMany');
    expect(block).toContain('where: { queueTokenId: d.tokenId, clinicId }');
    // VOID keeps amount/payment record for refund audit; never zeroed.
    expect(block).toContain("data: { status: 'VOID' }");
    expect(block).not.toContain('total: 0');
    // Invoice is only voided after the conditional cancel succeeds.
    expect(block.indexOf('cancelled.count === 0')).toBeLessThan(block.indexOf('tx.invoice.updateMany'));
  });
});
