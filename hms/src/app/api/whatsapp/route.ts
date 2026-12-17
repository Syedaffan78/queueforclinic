import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { padToken } from '@/lib/domain';
import { emitClinicEvent } from '@/lib/events';
import { allocateTokenTx } from '@/lib/queue';
import { checkRateLimit } from '@/lib/rate-limit';
import { fmtWait, parseInboundWhatsApp } from '@/lib/whatsapp';

function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return process.env.NODE_ENV !== 'production';
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  const expBuf = Buffer.from(expected);
  const sigBuf = Buffer.from(signatureHeader);
  if (expBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expBuf, sigBuf);
}

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === 'subscribe' && token && expected) {
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return new NextResponse(challenge ?? '', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    if (!verifyMetaSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }
    const inbound = parseInboundWhatsApp(body);
    if (!inbound || !inbound.waId || !inbound.clinicSlug) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const rl = checkRateLimit(`wa:${inbound.waId}`, 5, 10 * 60_000);
    if (!rl.ok) {
      return NextResponse.json(
        { ok: false, error: 'Too many WhatsApp booking requests' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
      );
    }

    const clinic = await db.clinic.findUnique({
      where: { slug: inbound.clinicSlug },
      include: {
        modules: { where: { moduleKey: 'WHATSAPP_QR' } },
        doctors: { where: { isActive: true }, take: 1 },
      },
    });

    if (!clinic || !clinic.modules[0]?.enabled || !clinic.doctors[0]) {
      return NextResponse.json({ ok: true, refused: 'module_or_clinic_unavailable' });
    }

    const { token, dateKey } = await allocateTokenTx({
      clinicId: clinic.id,
      doctorId: clinic.doctors[0].id,
      patientName: inbound.profileName || `WhatsApp ${inbound.waId.slice(-4)}`,
      patientPhone: inbound.waId,
      source: 'WHATSAPP',
    });
    emitClinicEvent(clinic.id, 'queue_updated');

    const trackUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/track/${clinic.slug}?dt=${dateKey}&t=${token.tokenNumber}`;
    const replyText = [
      `Token ${padToken(token.tokenNumber)} confirmed for ${clinic.name}.`,
      `Estimated wait: ${fmtWait(clinic.doctors[0].defaultMins)}.`,
      `Track live: ${trackUrl}`,
    ].join('\n');

    return NextResponse.json({
      ok: true,
      tokenNumber: token.tokenNumber,
      replyPreview: replyText,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
