import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { dayBoundsUtc, hasReportsPlan, padToken, todayKey } from '@/lib/domain';
import { getEffectivePermissions, requireTenantSession, isDoctorRole } from '@/lib/guard';
import { apiError } from '@/lib/http';

export async function GET(req: NextRequest) {
  try {
    const { user, clinicId } = await requireTenantSession();
    const clinic = await db.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        timezone: true,
        logoUrl: true,
        brandColor: true,
        opdHours: true,
      },
    });
    const dateKey = todayKey(clinic.timezone);
    const pinUnlocked = hasReportsPlan(clinic.plan) && isDoctorRole(user.role);

    const { start: dayStart, end: dayEnd } = dayBoundsUtc(dateKey, clinic.timezone);
    const [permissions, waitingCount, servingCount, doneCount, unpaidCount, revenueAgg, totalRevenueAgg, activeDoctors, recentLogs] =
      await Promise.all([
        getEffectivePermissions(clinicId, user.role, user.id),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'WAITING' } }),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'SERVING' } }),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'DONE' } }),
        pinUnlocked ? db.invoice.count({ where: { clinicId, status: { notIn: ['PAID', 'VOID'] } } }) : Promise.resolve(0),
        // Today's takings only (clinic-local day, by paidAt) — never all-time.
        pinUnlocked
          ? db.invoice.aggregate({
              where: { clinicId, status: 'PAID', paidAt: { gte: dayStart, lt: dayEnd } },
              _sum: { total: true },
            })
          : Promise.resolve({ _sum: { total: null } }),
        pinUnlocked
          ? db.invoice.aggregate({ where: { clinicId, status: 'PAID' }, _sum: { total: true } })
          : Promise.resolve({ _sum: { total: null } }),
        db.doctor.count({ where: { clinicId, isActive: true } }),
        user.role === 'DOCTOR'
          ? db.auditLog.findMany({
              where: { clinicId },
              orderBy: { createdAt: 'desc' },
              take: 5,
              select: { id: true, action: true, entityType: true, createdAt: true },
            })
          : db.queueToken
              .findMany({
                where: { clinicId, dateKey },
                orderBy: [{ doneAt: 'desc' }, { calledAt: 'desc' }, { createdAt: 'desc' }],
                take: 5,
                select: {
                  id: true,
                  tokenNumber: true,
                  status: true,
                  createdAt: true,
                  calledAt: true,
                  doneAt: true,
                },
              })
              .then((rows) =>
                rows
                  .map((t) => ({
                    id: t.id,
                    action: `TOKEN_#${padToken(t.tokenNumber)}_${
                      t.status === 'DONE'
                        ? 'COMPLETED'
                        : t.status === 'SERVING'
                          ? 'CALLED'
                          : t.status === 'SKIPPED'
                            ? 'ON_HOLD'
                            : t.status === 'CANCELLED'
                              ? 'CANCELLED'
                              : 'ISSUED'
                    }`,
                    entityType: 'QueueToken',
                    createdAt: t.doneAt ?? t.calledAt ?? t.createdAt,
                  }))
                  .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
              ),
      ]);

    const roleMetrics: Record<
      string,
      Array<{ label: string; value: string | number; href: string | null; sublabel?: string }>
    > = {
      DOCTOR: [
        { label: 'Today Tokens', value: waitingCount + servingCount + doneCount, href: '/app/desk' },
        { label: 'Active Doctors', value: activeDoctors, href: '/app/settings' },
        pinUnlocked
          ? {
              label: 'Collected Today',
              value: `₹${revenueAgg._sum.total ?? 0}`,
              sublabel: `Total collected ₹${totalRevenueAgg._sum.total ?? 0}`,
              href: '/app/billing',
            }
          : { label: 'Revenue', value: 'Doctor login only', href: null },
        pinUnlocked ? { label: 'Pending Bills', value: unpaidCount, href: '/app/billing' } : { label: 'Patient History', value: 'Doctor login only', href: null },
      ],
      RECEPTIONIST: [
        { label: 'Waiting', value: waitingCount, href: '/app/desk' },
        { label: 'Serving Now', value: servingCount, href: '/app/desk' },
        { label: 'Completed Today', value: doneCount, href: '/app/desk' },
        pinUnlocked ? { label: 'Unpaid Bills', value: unpaidCount, href: '/app/billing' } : { label: 'Revenue', value: 'Doctor login only', href: null },
      ],
    };

    const metrics = (roleMetrics[user.role] ?? roleMetrics.RECEPTIONIST).map((m) =>
      !hasReportsPlan(clinic.plan) && (m.href === '/app/billing' || /revenue|bills/i.test(m.label))
        ? { label: 'Your Plan', value: 'Basic · 70/day', href: '/app/plan' }
        : m
    );
    return NextResponse.json({
      user: { name: user.name, role: user.role },
      clinic,
      dateKey,
      metrics,
      permissions,
      recentLogs,
    });
  } catch (err) {
    return apiError(err);
  }
}
