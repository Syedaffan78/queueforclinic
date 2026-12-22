import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Resend } from 'resend';
import { isValidPhone10, normalizePhone10 } from '@/lib/domain';
import { checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';

export const preferredRegion = 'sin1';
export const maxDuration = 30;

const CONTACT_TO = 'hello@tasweekind.com';

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(100),
  clinic: z.string().trim().min(2, 'Please enter your clinic name.').max(120),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => isValidPhone10(v), 'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).'),
  message: z.string().trim().max(1500, 'Please keep your message under 1500 characters.').optional().default(''),
});

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST(req: NextRequest) {
  // Validate first: junk submissions must not burn the per-IP or global
  // daily allowance and block real enquiries.
  const body = await req.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message;
    return NextResponse.json(
      { error: first || 'Please check the form and try again.' },
      { status: 400 }
    );
  }

  const ip = getClientIp(req.headers);
  const rl = await checkSharedRateLimit(`contact:${ip}`, 5, 60 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a while, or email hello@tasweekind.com.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  // Global daily cap: distributed spam must not exhaust the shared Resend
  // quota and break welcome/OTP mail.
  const globalRl = await checkSharedRateLimit('contact:global', 50, 24 * 60 * 60_000);
  if (!globalRl.ok) {
    return NextResponse.json(
      { error: 'Too many requests today. Please email hello@tasweekind.com.' },
      { status: 429, headers: { 'Retry-After': String(globalRl.retryAfterSec) } }
    );
  }
  const { name, clinic, message } = parsed.data;
  const phone = normalizePhone10(parsed.data.phone);

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('[contact] RESEND_API_KEY is not configured');
    return NextResponse.json(
      { error: 'Could not send your request right now. Please email hello@tasweekind.com.' },
      { status: 503 }
    );
  }

  try {
    const resend = new Resend(apiKey);
    // Default to the verified tasweekind.com sender: onboarding@resend.dev
    // can only mail the Resend account owner, so it 502s for hello@.
    const from = process.env.RESEND_FROM_EMAIL || 'QueueForClinic <hello@tasweekind.com>';
    const { error } = await resend.emails.send({
      from,
      to: CONTACT_TO,
      subject: `Demo request — ${clinic.replace(/[\r\n]+/g, ' ')}`,
      text: [
        'New QueueForClinic demo request',
        '',
        `Name: ${name}`,
        `Clinic: ${clinic}`,
        `WhatsApp: +91 ${phone}`,
        '',
        message || '(no message)',
      ].join('\n'),
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
        <h2 style="margin:0 0 12px;">New QueueForClinic demo request</h2>
        <p style="margin:0 0 6px;"><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p style="margin:0 0 6px;"><strong>Clinic:</strong> ${escapeHtml(clinic)}</p>
        <p style="margin:0 0 6px;"><strong>WhatsApp:</strong> +91 ${escapeHtml(phone)}</p>
        ${message ? `<p style="margin:12px 0 0;white-space:pre-wrap;">${escapeHtml(message)}</p>` : ''}
      </div>`,
    });
    if (error) {
      console.error('[contact-resend-error]', error.name ?? 'send failed');
      return NextResponse.json(
        { error: 'Could not send your request. Please try again, or email hello@tasweekind.com.' },
        { status: 502 }
      );
    }
  } catch {
    console.error('[contact-resend-exception]');
    return NextResponse.json(
      { error: 'Could not send your request. Please try again, or email hello@tasweekind.com.' },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
