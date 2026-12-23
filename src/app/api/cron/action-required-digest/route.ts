import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sendGoogleChatAlert } from '@/lib/monitor';
import { renewalNotice } from '@/lib/renewal';

function safeEqual(a: string, b: string): boolean {
  const da = crypto.createHash('sha256').update(a).digest();
  const dbHash = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(da, dbHash);
}

async function run(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization') || '';
  const headerSecret = req.headers.get('x-cron-secret') || '';
  if (!secret || (!safeEqual(auth, `Bearer ${secret}`) && !safeEqual(headerSecret, secret))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [clinics, alerts] = await Promise.all([
    db.clinic.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, status: true, renewsAt: true, graceDays: true, plan: true },
    }),
    db.auditLog.findMany({
      where: { action: 'SYSTEM_ALERT' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { entityId: true, metadata: true, clinic: { select: { name: true } } },
    }),
  ]);

  const clinicLines: string[] = [];
  for (const c of clinics) {
    if (c.status === 'SUSPENDED') {
      clinicLines.push(`• ${c.name} [${c.plan}]: SUSPENDED`);
      continue;
    }
    const notice = renewalNotice(c);
    if (notice) {
      clinicLines.push(`• ${c.name} [${c.plan}]: ${notice.state.toUpperCase()} — ${notice.message}`);
    }
  }

  const openAlerts = alerts.filter((a) => {
    const meta = (a.metadata ?? {}) as { resolved?: boolean };
    return !meta.resolved;
  });

  if (clinicLines.length === 0 && openAlerts.length === 0) {
    return NextResponse.json({ ok: true, sent: false, reason: 'healthy' });
  }

  const lines = [
    `[HOURLY DIGEST] QueueForClinic — Action Required`,
    `Clinics monitored: ${clinics.length}`,
  ];
  if (clinicLines.length > 0) {
    lines.push('', `Hospital Issues (${clinicLines.length}):`, ...clinicLines);
  }
  if (openAlerts.length > 0) {
    lines.push(
      '',
      `Open System Alerts (${openAlerts.length}):`,
      ...openAlerts.slice(0, 10).map((a) => {
        const meta = (a.metadata ?? {}) as { context?: string; message?: string; severity?: string };
        return `• [${meta.severity || 'CRITICAL'}] ${a.clinic?.name ?? 'Platform'} · ${meta.context || a.entityId}: ${meta.message || 'Error'}`;
      })
    );
  }

  const res = await sendGoogleChatAlert(lines.join('\n'));
  return NextResponse.json({ ok: true, sent: res.sent, configured: res.configured, openAlerts: openAlerts.length, clinicIssues: clinicLines.length });
}

export const GET = run;
export const POST = run;
