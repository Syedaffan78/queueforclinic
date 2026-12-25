import { z } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/guard';
import { apiError } from '@/lib/http';
import { sendGoogleChatAlert } from '@/lib/monitor';
import { renewalNotice } from '@/lib/renewal';

const resolveSchema = z.union([
  z.object({ alertId: z.string().min(1) }),
  z.object({ resolveAll: z.literal(true), clinicName: z.string().optional() }),
]);

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireSuperAdmin();

    const [clinics, alerts] = await Promise.all([
      db.clinic.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          status: true,
          renewsAt: true,
          graceDays: true,
          phone: true,
        },
      }),
      db.auditLog.findMany({
        where: { action: 'SYSTEM_ALERT' },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          clinicId: true,
          entityId: true,
          metadata: true,
          createdAt: true,
          clinic: { select: { name: true, slug: true } },
        },
      }),
    ]);

    const clinicIssues = clinics
      .map((c) => {
        const notice = renewalNotice(c);
        if (c.status === 'SUSPENDED') {
          return {
            clinicId: c.id,
            name: c.name,
            slug: c.slug,
            plan: c.plan,
            severity: 'CRITICAL' as const,
            reason: 'SUSPENDED',
            message: 'Clinic is suspended and staff cannot access workspace.',
            renewsAt: c.renewsAt.toISOString(),
          };
        }
        if (notice) {
          return {
            clinicId: c.id,
            name: c.name,
            slug: c.slug,
            plan: c.plan,
            severity: notice.state === 'expired' || notice.state === 'grace' ? ('CRITICAL' as const) : ('WARN' as const),
            reason: notice.state.toUpperCase(),
            message: notice.message,
            renewsAt: c.renewsAt.toISOString(),
          };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const systemAlerts = alerts
      .map((a) => {
        const meta = (a.metadata ?? {}) as {
          severity?: string;
          context?: string;
          message?: string;
          resolved?: boolean;
          resolvedAt?: string;
        };
        if (meta.resolved) return null;
        return {
          id: a.id,
          clinicName: a.clinic?.name ?? 'Platform',
          clinicSlug: a.clinic?.slug ?? null,
          severity: meta.severity || 'CRITICAL',
          context: meta.context || a.entityId,
          message: meta.message || 'Unhandled system error',
          createdAt: a.createdAt.toISOString(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const webhookConfigured = Boolean(process.env.GOOGLE_CHAT_WEBHOOK_URL || process.env.ERROR_WEBHOOK_URL);

    return NextResponse.json({
      webhookConfigured,
      totalClinics: clinics.length,
      summary: {
        criticalClinics: clinicIssues.filter((i) => i.severity === 'CRITICAL').length,
        expiringClinics: clinicIssues.filter((i) => i.severity === 'WARN').length,
        systemAlerts: systemAlerts.length,
      },
      clinicIssues,
      systemAlerts,
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST() {
  try {
    await requireSuperAdmin();
    const res = await sendGoogleChatAlert(
      '[INFO] QueueForClinic test alert: Google Chat webhook is connected and working.'
    );
    if (!res.configured) {
      return NextResponse.json(
        { error: 'GOOGLE_CHAT_WEBHOOK_URL (or ERROR_WEBHOOK_URL) is not configured yet.' },
        { status: 400 }
      );
    }
    if (!res.sent) {
      return NextResponse.json(
        { error: 'Google Chat rejected the test webhook request. Double-check the URL.' },
        { status: 502 }
      );
    }
    return NextResponse.json({ ok: true, message: 'Test alert sent to Google Chat.' });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireSuperAdmin();
    const parsed = resolveSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    if ('resolveAll' in parsed.data) {
      const clinicFilter = parsed.data.clinicName && parsed.data.clinicName !== 'ALL' ? parsed.data.clinicName : undefined;
      const allAlerts = await db.auditLog.findMany({
        where: { action: 'SYSTEM_ALERT' },
        select: { id: true, metadata: true, clinic: { select: { name: true } } },
        take: 200,
      });
      const unresolved = allAlerts.filter((a) => {
        const meta = (a.metadata ?? {}) as { resolved?: boolean };
        if (meta.resolved) return false;
        if (clinicFilter) {
          const label = a.clinic?.name ?? 'Platform';
          return label === clinicFilter;
        }
        return true;
      });
      const resolvedAt = new Date().toISOString();
      await Promise.all(
        unresolved.map((a) => {
          const prev = (a.metadata ?? {}) as Record<string, unknown>;
          return db.auditLog.update({
            where: { id: a.id },
            data: {
              metadata: {
                ...prev,
                resolved: true,
                resolvedAt,
                resolvedBy: admin.email,
              },
            },
          });
        })
      );
      if (unresolved.length > 0) {
        await sendGoogleChatAlert(
          `[RESOLVED] ${unresolved.length} QueueForClinic system alert(s) marked resolved by ${admin.email}.`
        );
      }
      return NextResponse.json({ ok: true, resolvedCount: unresolved.length, resolvedAt });
    }

    const existing = await db.auditLog.findFirst({
      where: { id: parsed.data.alertId, action: 'SYSTEM_ALERT' },
      select: { id: true, entityId: true, metadata: true, clinic: { select: { name: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    }
    const prev = (existing.metadata ?? {}) as Record<string, unknown>;
    const resolvedAt = new Date().toISOString();
    await db.auditLog.update({
      where: { id: existing.id },
      data: {
        metadata: {
          ...prev,
          resolved: true,
          resolvedAt,
          resolvedBy: admin.email,
        },
      },
    });
    const clinicLabel = existing.clinic?.name ?? 'Platform';
    const ctx = typeof prev.context === 'string' ? prev.context : existing.entityId;
    await sendGoogleChatAlert(
      `[RESOLVED] QueueForClinic (${clinicLabel} · ${ctx}) was marked resolved by ${admin.email}.`
    );
    return NextResponse.json({ ok: true, id: existing.id, resolvedAt });
  } catch (err) {
    return apiError(err);
  }
}
