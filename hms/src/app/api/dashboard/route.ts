import { NextRequest, NextResponse } from 'next/server';
import { isAdminPinUnlocked } from '@/lib/admin-pin';
import { db } from '@/lib/db';
import { hasReportsPlan, todayKey } from '@/lib/domain';
import { getEffectivePermissions, requireTenantSession } from '@/lib/guard';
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
    const pinUnlocked = hasReportsPlan(clinic.plan) && (await isAdminPinUnlocked(req, clinicId));

    const [permissions, waitingCount, servingCount, doneCount, unpaidCount, revenueAgg, activeDoctors, recentLogs] =
      await Promise.all([
        getEffectivePermissions(clinicId, user.role, user.id),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'WAITING' } }),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'SERVING' } }),
        db.queueToken.count({ where: { clinicId, dateKey, status: 'DONE' } }),
        pinUnlocked ? db.invoice.count({ where: { clinicId, status: { not: 'PAID' } } }) : Promise.resolve(0),
pinUnlocked ? db.invoice.aggregate({ where: { clinicId, status: 'PAID' }, _sum: { total: true } }) : Promise.resolve({ _sum: { total: null } }),
        db.doctor.count({ where: { clinicId, isActive: true } }),
        user.role === 'CLINIC_ADMIN'
          ? db.auditLog.findMany({
              where: { clinicId },
              orderBy: { createdAt: 'desc' },
              take: 5,
              select: { id: true, action: true, entityType: true, createdAt: true },
            })
          : Promise.resolve([]),
      ]);

    const roleMetrics: Record<
      string,
      Array<{ label: string; value: string | number; href: string }>
    > = {
      CLINIC_ADMIN: [
        { label: 'Today Tokens', value: waitingCount + servingCount + doneCount, href: '/app/desk' },
        { label: 'Active Doctors', value: activeDoctors, href: '/app/settings' },
        pinUnlocked ? { label: 'Collected Revenue', value: `₹${revenueAgg._sum.total ?? 0}`, href: '/app/billing' } : { label: 'Revenue', value: 'Doctor PIN locked', href: '/app/billing' },
        pinUnlocked ? { label: 'Pending Bills', value: unpaidCount, href: '/app/billing' } : { label: 'Patient History', value: 'Doctor PIN locked', href: '/app/patients' },
      ],
      RECEPTIONIST: [
        { label: 'Waiting', value: waitingCount, href: '/app/desk' },
        { label: 'Serving Now', value: servingCount, href: '/app/desk' },
        { label: 'Completed Today', value: doneCount, href: '/app/desk' },
        pinUnlocked ? { label: 'Unpaid Bills', value: unpaidCount, href: '/app/billing' } : { label: 'Revenue', value: 'Doctor PIN locked', href: '/app/billing' },
      ],
      DOCTOR: [
        { label: 'Patients Waiting', value: waitingCount, href: '/app/doctor' },
        { label: 'Now Serving', value: servingCount, href: '/app/doctor' },
        { label: 'Consultations Done', value: doneCount, href: '/app/doctor' },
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
