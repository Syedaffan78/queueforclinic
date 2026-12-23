import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const clinicFindUnique = vi.fn();
const clinicFindMany = vi.fn();
const doctorFindMany = vi.fn();
const queueTokenFindMany = vi.fn();

vi.mock('@/lib/db', () => ({
  db: {
    clinic: {
      findUnique: (...args: unknown[]) => clinicFindUnique(...args),
      findMany: (...args: unknown[]) => clinicFindMany(...args),
    },
    doctor: { findMany: (...args: unknown[]) => doctorFindMany(...args) },
    queueToken: { findMany: (...args: unknown[]) => queueTokenFindMany(...args) },
  },
}));

// Avoid pulling guard -> auth -> next-auth into the test via apiError.
vi.mock('@/lib/http', async () => {
  const { NextResponse } = await import('next/server');
  return { apiError: () => NextResponse.json({ error: 'Internal server error' }, { status: 500 }) };
});

import { GET as queueGET } from '@/app/api/public/queue/route';
import { GET as clinicsGET } from '@/app/api/public/clinics/route';

// Unique IP per test so in-memory rate-limit buckets never leak between tests.
const freshIp = () =>
  `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

const queueReq = (ip: string) =>
  new NextRequest('http://localhost/api/public/queue?slug=drill-clinic', {
    headers: { 'x-real-ip': ip },
  });
const clinicsReq = (ip: string) =>
  new NextRequest('http://localhost/api/public/clinics', {
    headers: { 'x-real-ip': ip },
  });

describe('public API hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // DB row deliberately carries the sensitive fields: the public response
    // must not leak them even if they are present on the record.
    clinicFindUnique.mockResolvedValue({
      id: 'clinic-1',
      slug: 'drill-clinic',
      name: 'Drill Clinic',
      tagline: '',
      address: '1 Drill Street',
      logoUrl: null,
      brandColor: null,
      phone: '9845011223',
      upiId: 'secret@upi',
      opdHours: '9 AM - 9 PM',
      shiftTimings: null,
      timezone: 'Asia/Kolkata',
      status: 'ACTIVE',
      renewsAt: new Date(Date.now() + 30 * 24 * 3600_000),
      graceDays: 3,
      opdBookingOpen: true,
      plan: 'ULTRA',
      paymentGatewayEnabled: true,
      whatsappCloudApiEnabled: true,
    });
    clinicFindMany.mockResolvedValue([]);
    doctorFindMany.mockResolvedValue([
      { id: 'doc-1', name: 'Dr Drill', specialty: 'GP', consultationFee: 0, defaultMins: 10, doctorState: 'in', shifts: [] },
    ]);
    queueTokenFindMany.mockResolvedValue([]);
  });

  it('public queue response has no upiId/plan/payment fields, and select excludes them', async () => {
    const res = await queueGET(queueReq(freshIp()));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.clinic.name).toBe('Drill Clinic');
    expect(body.clinic).not.toHaveProperty('upiId');
    expect(body.clinic).not.toHaveProperty('plan');
    expect(body.clinic).not.toHaveProperty('paymentEnabled');
    expect(body.clinic).not.toHaveProperty('messagingMode');
    expect(body).not.toHaveProperty('paymentTestMode');
    expect(JSON.stringify(body)).not.toContain('secret@upi');
    expect(JSON.stringify(body)).not.toContain('ULTRA');

    const select = clinicFindUnique.mock.calls[0][0].select;
    expect(select).not.toHaveProperty('upiId');
    expect(select).not.toHaveProperty('plan');
    expect(select).not.toHaveProperty('paymentGatewayEnabled');
    expect(select).not.toHaveProperty('whatsappCloudApiEnabled');
  });

  it('public queue GET allows 600/min/IP then 429 with Retry-After', async () => {
    const ip = freshIp();
    for (let i = 0; i < 600; i++) {
      expect((await queueGET(queueReq(ip))).status).toBe(200);
    }
    const blocked = await queueGET(queueReq(ip));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    // A different IP is unaffected.
    expect((await queueGET(queueReq(freshIp()))).status).toBe(200);
  });

  it('public clinics GET allows 60/min/IP then 429 with Retry-After', async () => {
    const ip = freshIp();
    for (let i = 0; i < 60; i++) {
      expect((await clinicsGET(clinicsReq(ip))).status).toBe(200);
    }
    const blocked = await clinicsGET(clinicsReq(ip));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect((await clinicsGET(clinicsReq(freshIp()))).status).toBe(200);
  });
});
