import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dayBoundsUtc, todayKey } from './domain';

const invoiceAggregate = vi.fn(async (args: { where: Record<string, unknown> }) =>
  args.where.paidAt ? { _sum: { total: 1500 } } : { _sum: { total: 185000 } }
);

vi.mock('@/lib/db', () => ({
  db: {
    clinic: {
      findUniqueOrThrow: vi.fn(async () => ({
        id: 'clinic-1', name: 'Global Hospital', slug: 'global-hospital',
        plan: 'PRO', timezone: 'Asia/Kolkata', logoUrl: null, brandColor: null, opdHours: null,
      })),
    },
    queueToken: { count: vi.fn(async () => 0) },
    invoice: {
      count: vi.fn(async () => 3),
      aggregate: (...a: unknown[]) => invoiceAggregate(...(a as [{ where: Record<string, unknown> }])),
    },
    doctor: { count: vi.fn(async () => 1) },
    auditLog: { findMany: vi.fn(async () => []) },
  },
}));

vi.mock('@/lib/guard', () => ({
  requireTenantSession: vi.fn(async () => ({
    clinicId: 'clinic-1',
    user: { id: 'user-1', name: 'Dr Ashfaq', role: 'CLINIC_ADMIN' },
  })),
  getEffectivePermissions: vi.fn(async () => []),
  isDoctorRole: (role: string) => role === 'DOCTOR' || role === 'CLINIC_ADMIN',
}));

vi.mock('@/lib/http', async () => {
  const { NextResponse } = await import('next/server');
  return { apiError: () => NextResponse.json({ error: 'Internal server error' }, { status: 500 }) };
});

import { GET as dashboardGET } from '@/app/api/dashboard/route';

describe('dashboard revenue: today only, total labelled', () => {
  it('dayBoundsUtc gives IST midnight bounds', () => {
    const { start, end } = dayBoundsUtc('2026-12-23', 'Asia/Kolkata');
    expect(start.toISOString()).toBe('2026-12-22T18:30:00.000Z');
    expect(end.toISOString()).toBe('2026-12-23T18:30:00.000Z');
  });

  it('Collected Today filters PAID by clinic-local paidAt day; total is sublabel', async () => {
    const res = await dashboardGET(new NextRequest('http://localhost/api/dashboard'));
    expect(res.status).toBe(200);
    const body = await res.json();
    const metric = body.metrics.find((m: { label: string }) => m.label === 'Collected Today');
    expect(metric).toBeTruthy();
    expect(metric.value).toBe('₹1500');
    expect(metric.sublabel).toBe('Total collected ₹185000');
    expect(body.metrics.some((m: { label: string }) => m.label === 'Collected Revenue')).toBe(false);

    const todayCall = invoiceAggregate.mock.calls.find((c) => c[0].where.paidAt);
    const { start, end } = dayBoundsUtc(todayKey('Asia/Kolkata'), 'Asia/Kolkata');
    expect(todayCall?.[0].where).toEqual({
      clinicId: 'clinic-1',
      status: 'PAID',
      paidAt: { gte: start, lt: end },
    });
  });
});
