import { Resend } from 'resend';
import type { PlanTier } from '@prisma/client';
import { PLAN_ENTITLEMENTS } from '@/lib/domain';

export interface WelcomeEmailParams {
  to: string;
  recipientName: string;
  role: 'DOCTOR' | 'RECEPTIONIST' | 'CLINIC_ADMIN';
  hospitalName: string;
  hospitalSlug: string;
  temporaryPassword?: string;
  loginUrl: string;
  plan?: PlanTier;
  renewsAt?: Date;
  isEmailUpdate?: boolean;
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderEmailShell(content: string, footer: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:36px 16px;background-color:#f7f6f3;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue',Arial,sans-serif;color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background-color:#ffffff;border:1px solid #eaeaea;border-radius:10px;padding:32px;">
          <tr>
            <td>
              <div style="font-size:13px;font-weight:600;letter-spacing:-0.01em;color:#111111;margin-bottom:24px;">QueueForClinic</div>
              ${content}
              <div style="margin-top:28px;padding-top:16px;border-top:1px solid #eaeaea;font-size:12px;line-height:1.5;color:#787774;">
                ${footer}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export function buildWelcomeEmailHtml(p: WelcomeEmailParams): string {
  const isDoctor = p.role === 'DOCTOR' || p.role === 'CLINIC_ADMIN';
  const roleLabel =
    p.role === 'DOCTOR' ? 'Doctor' : p.role === 'CLINIC_ADMIN' ? 'Hospital Admin' : 'Receptionist';
  const ent = p.plan ? PLAN_ENTITLEMENTS[p.plan] : null;
  const renewStr = p.renewsAt ? p.renewsAt.toISOString().slice(0, 10) : '';
  const badgeBg = isDoctor ? '#e1f3fe' : '#edf3ec';
  const badgeColor = isDoctor ? '#1f6c9f' : '#346538';
  const accessSummary = isDoctor
    ? 'Your workspace includes Queue Desk, Doctor OPD, Patients, Billing, Analytics, and Settings.'
    : 'Your workspace includes Queue Desk and Your Plan.';
  const ctaLabel = p.role === 'DOCTOR' ? 'Sign in as Doctor' : p.role === 'CLINIC_ADMIN' ? 'Sign in as Admin' : 'Sign in as Reception';

  const content = `
    <div style="display:inline-block;padding:3px 10px;border-radius:9999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;margin-bottom:14px;">
      ${roleLabel}
    </div>
    <h1 style="margin:0 0 10px;font-size:22px;font-weight:600;line-height:1.25;letter-spacing:-0.02em;color:#111111;">
      ${p.isEmailUpdate ? 'Your sign-in email was updated' : `Your ${roleLabel} login is ready`}
    </h1>
    <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#615d59;">
      Hi ${escapeHtml(p.recipientName)}, your account for <strong style="color:#111111;">${escapeHtml(p.hospitalName)}</strong> is active. ${accessSummary}
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f7f6f3;border:1px solid #eaeaea;border-radius:8px;margin-bottom:20px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.6;">
          <div style="color:#787774;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:2px;">Sign-in email</div>
          <div style="color:#111111;font-weight:600;word-break:break-all;">${escapeHtml(p.to)}</div>
          ${
            p.temporaryPassword
              ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid #eaeaea;">
                  <div style="color:#787774;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">Temporary password</div>
                  <code style="display:inline-block;background-color:#ffffff;border:1px solid #eaeaea;border-radius:4px;padding:3px 8px;font-family:'SF Mono','JetBrains Mono',ui-monospace,Menlo,monospace;font-size:13px;color:#111111;">${escapeHtml(p.temporaryPassword)}</code>
                </div>`
              : `<div style="margin-top:12px;padding-top:12px;border-top:1px solid #eaeaea;">
                  <div style="color:#787774;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:2px;">Clinic</div>
                  <div style="color:#111111;font-weight:600;">${escapeHtml(p.hospitalName)}</div>
                </div>`
          }
        </td>
      </tr>
    </table>

    ${
      p.role === 'DOCTOR' && p.plan && ent
        ? `<div style="border:1px solid #eaeaea;border-radius:8px;padding:12px 16px;margin-bottom:20px;font-size:13px;line-height:1.5;color:#615d59;">
            <strong style="color:#111111;">${escapeHtml(p.plan)} plan</strong> &middot; Up to ${ent.maxDoctors} doctors &middot; ${ent.dailyTokenCap} daily tokens${renewStr ? ` &middot; Renews ${escapeHtml(renewStr)}` : ''}
          </div>`
        : ''
    }

    <a href="${escapeHtml(p.loginUrl)}" style="display:inline-block;background-color:#111111;color:#ffffff;text-decoration:none;font-size:14px;font-weight:500;padding:11px 20px;border-radius:6px;">
      ${ctaLabel}
    </a>
    ${
      p.temporaryPassword
        ? `<p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#787774;">Please change your password after signing in under Change Password.</p>`
        : ''
    }
  `;

  return renderEmailShell(
    content,
    `Sent by QueueForClinic for ${escapeHtml(p.hospitalName)}. If you did not expect this email, you can ignore it.`
  );
}

/**
 * Sends a welcome email via Resend. Non-throwing so staff creation never fails
 * if RESEND_API_KEY is not configured yet.
 */
export async function sendWelcomeEmail(params: WelcomeEmailParams): Promise<{ sent: boolean; id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(`[email:preview] Welcome email to ${params.to} (${params.role} @ ${params.hospitalName})`);
    return { sent: false };
  }

  try {
    const resend = new Resend(apiKey);
    const from = process.env.RESEND_FROM_EMAIL || 'QueueForClinic <onboarding@resend.dev>';
    const subject = params.isEmailUpdate
      ? `Email updated — ${params.hospitalName} (QueueForClinic)`
      : params.role === 'DOCTOR' && params.plan
      ? `Doctor login ready — ${params.hospitalName} (${params.plan} Plan)`
      : params.role==='DOCTOR' ? `Doctor login ready — ${params.hospitalName}` : `Reception login ready — ${params.hospitalName}`;

    const { data, error } = await resend.emails.send({
      from,
      to: params.to,
      subject,
      html: buildWelcomeEmailHtml(params),
    });

    if (error) {
      console.error('[resend-error]', error);
      return { sent: false };
    }
    return { sent: true, id: data?.id };
  } catch (err) {
    console.error('[resend-exception]', err);
    return { sent: false };
  }
}

/**
 * Sends a 6-digit password code via Resend. Never logs the code.
 * Returns configured:false when RESEND_API_KEY is missing so callers can be honest.
 */
export async function sendPasswordCodeEmail(params: {
  to: string;
  recipientName: string;
  code: string;
  purpose?: string;
}): Promise<{ sent: boolean; configured: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, configured: false };
  try {
    const resend = new Resend(apiKey);
    const from = process.env.RESEND_FROM_EMAIL || 'QueueForClinic <onboarding@resend.dev>';
    const { error } = await resend.emails.send({
      from,
      to: params.to,
      subject: `Your QueueForClinic ${params.purpose||'password'} code`,
      html: renderEmailShell(
        `<h1 style="margin:0 0 10px;font-size:20px;font-weight:600;line-height:1.25;letter-spacing:-0.02em;color:#111111;">Your verification code</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#615d59;">
          Hi ${escapeHtml(params.recipientName)}, use this code to verify your ${escapeHtml(params.purpose || 'password')} request.
        </p>
        <div style="background-color:#f7f6f3;border:1px solid #eaeaea;border-radius:8px;padding:16px;text-align:center;margin-bottom:16px;">
          <span style="font-family:'SF Mono','JetBrains Mono',ui-monospace,Menlo,monospace;font-size:30px;font-weight:600;letter-spacing:8px;color:#111111;">${escapeHtml(params.code)}</span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#787774;">This code expires in 10 minutes.</p>`,
        'If you did not request this code, you can safely ignore this email.'
      ),
    });
    if (error) {
      console.error('[resend-password-code-error]', error.name ?? 'send failed');
      return { sent: false, configured: true };
    }
    return { sent: true, configured: true };
  } catch {
    console.error('[resend-password-code-exception]');
    return { sent: false, configured: true };
  }
}
