import { Resend } from 'resend';
import { formatRenewalDate, renewalNotice, type RenewalClinicLike, type RenewalNotice } from '@/lib/renewal';

// Renewal reminder email. Deliberately NOT wired to any cron/scheduler yet.
//
// Safety gates, in order:
//  1. RENEWAL_REMINDER_EMAIL_ENABLED must be exactly "true" (default off).
//  2. The clinic must actually be due (within 7 days / grace / expired).
//  3. RESEND_API_KEY must be configured (same key as password-code email).
// Until Syed enables the flag and approves a scheduler, nothing is ever sent.

export function isRenewalReminderEmailEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.RENEWAL_REMINDER_EMAIL_ENABLED === 'true';
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface RenewalEmailParams {
  to: string;
  recipientName: string;
  clinicName: string;
  plan?: string;
  clinic: RenewalClinicLike;
}

export function buildRenewalReminderEmail(
  params: RenewalEmailParams,
  notice: RenewalNotice
): { subject: string; html: string } {
  const date = notice.renewsAt ? formatRenewalDate(notice.renewsAt) : '';
  const subject =
    notice.state === 'expired'
      ? `Your QueueForClinic plan has ended — ${params.clinicName}`
      : `Your QueueForClinic plan ends on ${date} — ${params.clinicName}`;
  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px 16px;background:#f6f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid rgba(0,0,0,0.08);border-radius:14px;padding:28px;">
    <div style="font-size:13px;font-weight:700;color:#0066e8;">QueueForClinic</div>
    <h1 style="margin:10px 0 6px;font-size:22px;font-weight:600;">Plan renewal reminder</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#615d59;">
      Hi ${escapeHtml(params.recipientName)}, this is about <strong>${escapeHtml(params.clinicName)}</strong>${
        params.plan ? ` (${escapeHtml(params.plan)} plan)` : ''
      }.
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.55;">${escapeHtml(notice.message)}</p>
    <p style="margin:0;font-size:14px;line-height:1.55;color:#615d59;">
      Reply to this email or contact us to renew. Thank you.
    </p>
  </div>
</body>
</html>`.trim();
  return { subject, html };
}

export type RenewalEmailResult =
  | { sent: true; id?: string }
  | { sent: false; reason: 'disabled' | 'not-due' | 'not-configured' | 'send-failed' };

export interface RenewalEmailDeps {
  env?: Record<string, string | undefined>;
  nowMs?: number;
  /** Injectable sender for tests. Defaults to Resend. */
  send?: (msg: { from: string; to: string; subject: string; html: string }) => Promise<{ id?: string }>;
}

export async function sendRenewalReminderEmail(
  params: RenewalEmailParams,
  deps: RenewalEmailDeps = {}
): Promise<RenewalEmailResult> {
  const env = deps.env ?? process.env;
  if (!isRenewalReminderEmailEnabled(env)) return { sent: false, reason: 'disabled' };

  const notice = renewalNotice(params.clinic, deps.nowMs ?? Date.now());
  if (!notice) return { sent: false, reason: 'not-due' };

  const { subject, html } = buildRenewalReminderEmail(params, notice);
  const from = env.RESEND_FROM_EMAIL || 'QueueForClinic <onboarding@resend.dev>';

  try {
    if (deps.send) {
      const { id } = await deps.send({ from, to: params.to, subject, html });
      return { sent: true, id };
    }
    const apiKey = env.RESEND_API_KEY;
    if (!apiKey) return { sent: false, reason: 'not-configured' };
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({ from, to: params.to, subject, html });
    if (error) {
      console.error('[resend-renewal-error]', error.name ?? 'send failed');
      return { sent: false, reason: 'send-failed' };
    }
    return { sent: true, id: data?.id };
  } catch {
    console.error('[resend-renewal-exception]');
    return { sent: false, reason: 'send-failed' };
  }
}
