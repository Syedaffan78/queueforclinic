import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { renewalNotice } from '@/lib/renewal';
import { isRenewalReminderEmailEnabled, sendRenewalReminderEmail } from '@/lib/renewal-email';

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
  // Hard gate: no real email until Syed enables RENEWAL_REMINDER_EMAIL_ENABLED=true.
  if (!isRenewalReminderEmailEnabled()) return NextResponse.json({ ok: true, disabled: true, sent: 0 });
  const clinics = await db.clinic.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true, plan: true, status: true, renewsAt: true, graceDays: true,
      users: { where: { isActive: true, role: { in: ['DOCTOR', 'CLINIC_ADMIN'] } }, select: { email: true, name: true }, take: 1 } },
  });
  let sent = 0, skipped = 0;
  for (const clinic of clinics) {
    const notice = renewalNotice(clinic);
    const user = clinic.users[0];
    if (!notice || !user) { skipped++; continue; }
    const dedupeKey = `${clinic.id}:${clinic.renewsAt.toISOString()}:${notice.state}:${notice.daysToExpiry ?? ''}`;
    const already = await db.auditLog.findFirst({ where: { clinicId: clinic.id, action: 'RENEWAL_REMINDER_EMAIL', entityId: dedupeKey }, select: { id: true } });
    if (already) { skipped++; continue; }
    const result = await sendRenewalReminderEmail({ to: user.email, recipientName: user.name, clinicName: clinic.name, plan: clinic.plan, clinic });
    if (result.sent) {
      await db.auditLog.create({ data: { clinicId: clinic.id, action: 'RENEWAL_REMINDER_EMAIL', entityType: 'Clinic', entityId: dedupeKey, metadata: { state: notice.state } } });
      sent++;
    } else skipped++;
  }
  return NextResponse.json({ ok: true, sent, skipped });
}
export const GET = run;
export const POST = run;
