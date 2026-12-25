import { Resend } from 'resend';
import type { PlanTier } from '@prisma/client';
import { PLAN_ENTITLEMENTS } from '@/lib/domain';

export interface WelcomeEmailParams {
  to: string;
  recipientName: string;
  role: 'DOCTOR' | 'RECEPTIONIST';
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

export function buildWelcomeEmailHtml(p: WelcomeEmailParams): string {
  const roleLabel = p.role === 'DOCTOR' ? 'Doctor' : 'Receptionist';
  const ent = p.plan ? PLAN_ENTITLEMENTS[p.plan] : null;
  const renewStr = p.renewsAt ? p.renewsAt.toISOString().slice(0, 10) : '';

  const isDoctor = p.role === 'DOCTOR';
  const roleSummary = isDoctor
    ? 'You can manage your clinic workspace, queue, patients, and settings.'
    : 'You can manage the daily queue desk and view your plan.';

  const renderAccessTable = (heading: string, rows: Array<[string, string]>) => `
        <div style="font-size:12px;font-weight:600;color:#615d59;margin:0 0 6px;">${escapeHtml(heading)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid rgba(0,0,0,0.08);border-radius:10px;margin-bottom:18px;font-size:13px;border-collapse:separate;overflow:hidden;">
          <tr>
            <th align="left" style="padding:9px 12px;background:#f7f8f7;color:#111111;font-weight:600;border-bottom:1px solid rgba(0,0,0,0.08);">Page</th>
            <th align="left" style="padding:9px 12px;background:#f7f8f7;color:#111111;font-weight:600;border-bottom:1px solid rgba(0,0,0,0.08);">Access</th>
          </tr>
          ${rows
            .map(
              ([page, access], i) => `<tr>
            <td style="padding:8px 12px;color:#111111;font-weight:500;${i < rows.length - 1 ? 'border-bottom:1px solid rgba(0,0,0,0.06);' : ''}">${escapeHtml(page)}</td>
            <td style="padding:8px 12px;color:#615d59;${i < rows.length - 1 ? 'border-bottom:1px solid rgba(0,0,0,0.06);' : ''}">${escapeHtml(access)}</td>
          </tr>`
            )
            .join('')}
        </table>`;

  const doctorRows: Array<[string, string]> = [
    ['Queue Desk', 'Issue tokens & manage daily queue'],
    ['Doctor OPD', 'Call, hold, complete & set status'],
    ['Patients', 'View & manage patient records'],
    ...(p.plan === 'PRO' || p.plan === 'ULTRA'
      ? ([
          ['Billing', 'Invoices & payment tracking'],
          ['Analytics', 'OPD volume & revenue reports'],
        ] as Array<[string, string]>)
      : []),
    ['Settings', 'Hours, branding & staff login'],
  ];

  const receptionRows: Array<[string, string]> = [
    ['Workspace', 'Daily clinic overview'],
    ['Queue Desk', 'Issue tokens & manage daily queue'],
    ['Your Plan', 'View active clinic plan'],
    ['Change Password', 'Manage your login'],
  ];

  const accessTableHtml = isDoctor
    ? `${renderAccessTable('Doctor access', doctorRows)}${renderAccessTable('Reception access', receptionRows)}`
    : renderAccessTable('Your access', receptionRows);

  return `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:32px 16px;background:#f7f8f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid rgba(0,0,0,0.08);border-radius:14px;">
    <tr>
      <td style="padding:28px;">
        <div style="font-size:13px;font-weight:700;color:#0066e8;letter-spacing:-0.01em;">QueueForClinic</div>
        <h1 style="margin:10px 0 6px;font-size:22px;font-weight:600;letter-spacing:-0.02em;color:#111111;">
          ${p.isEmailUpdate ? 'Your workspace email was updated' : `Welcome to ${escapeHtml(p.hospitalName)}`}
        </h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#615d59;">
          Hi ${escapeHtml(p.recipientName)}, your <strong>${roleLabel} login</strong> for <strong>${escapeHtml(p.hospitalName)}</strong> is ready. ${roleSummary}
        </p>

        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f7f8f7;border-radius:10px;margin-bottom:20px;font-size:13px;">
          <tr>
            <td style="padding:14px 16px;">
              <div style="margin-bottom:6px;"><span style="color:#757575;">Email:</span> <strong>${escapeHtml(p.to)}</strong></div>
              ${
                p.temporaryPassword
                  ? `<div><span style="color:#757575;">Password:</span> <code style="background:#ffffff;padding:2px 6px;border-radius:4px;border:1px solid rgba(0,0,0,0.08);">${escapeHtml(p.temporaryPassword)}</code></div>`
                  : `<div><span style="color:#757575;">Hospital:</span> <strong>${escapeHtml(p.hospitalName)}</strong></div>`
              }
            </td>
          </tr>
        </table>

        ${
          isDoctor && p.plan && ent
            ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid rgba(0,102,232,0.2);background:#e6f3fe;border-radius:10px;margin-bottom:20px;font-size:13px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-weight:600;color:#0066e8;margin-bottom:4px;">Subscription Plan · ${p.plan} (₹${ent.priceMonthlyInr.toLocaleString('en-IN')}/mo)</div>
                    <div style="color:#111111;">Up to ${ent.maxDoctors} Doctors · ${ent.dailyTokenCap} Daily Tokens${renewStr ? ` · Renews ${renewStr}` : ''}</div>
                  </td>
                </tr>
              </table>`
            : ''
        }

        ${accessTableHtml}

        <a href="${escapeHtml(p.loginUrl)}" style="display:inline-block;background:#0066e8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:8px;">
          ${p.role === 'DOCTOR' ? 'Sign in as Doctor →' : 'Sign in as Reception →'}
        </a>

        <p style="margin:24px 0 0;font-size:12px;color:#757575;">
          Sent by QueueForClinic on behalf of ${escapeHtml(p.hospitalName)}.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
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
    const from = process.env.RESEND_FROM_EMAIL || 'QueueForClinic <hello@tasweekind.com>';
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
    const from = process.env.RESEND_FROM_EMAIL || 'QueueForClinic <hello@tasweekind.com>';
    const { error } = await resend.emails.send({
      from,
      to: params.to,
      subject: `Your QueueForClinic ${params.purpose||'password'} code`,
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
        <p>Hi ${escapeHtml(params.recipientName)},</p>
        <p>Your QueueForClinic ${escapeHtml(params.purpose||'password')} code is:</p>
        <p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0;">${escapeHtml(params.code)}</p>
        <p>It expires in 10 minutes. If you did not ask for this, ignore this email.</p>
      </div>`,
    });
    if (error) {
      console.error('[resend-password-code-error]', {
        name: error.name ?? 'send failed',
        message: error.message,
      });
      return { sent: false, configured: true };
    }
    return { sent: true, configured: true };
  } catch (err) {
    console.error(
      '[resend-password-code-exception]',
      err instanceof Error ? { name: err.name, message: err.message } : 'unknown error'
    );
    return { sent: false, configured: true };
  }
}
