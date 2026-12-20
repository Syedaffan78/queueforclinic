import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ADMIN_PIN_COOKIE, ADMIN_PIN_UNLOCK_MS, adminPinCookie, canTenantSetAdminPin, consumeAdminPinCode, createAdminPinCode, getAdminPinHash, isAdminPinUnlocked, isValidAdminPin, setAdminPin, verifyAdminPin } from '@/lib/admin-pin';
import { db } from '@/lib/db';
import { sendPasswordCodeEmail } from '@/lib/email';
import { requireTenantSession } from '@/lib/guard';
import { apiError } from '@/lib/http';
import { checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';
export async function GET(req: NextRequest) { try { const { clinicId } = await requireTenantSession(); const hash = await getAdminPinHash(clinicId); return NextResponse.json({ hasPin: Boolean(hash), unlocked: await isAdminPinUnlocked(req, clinicId) }); } catch (e) { return apiError(e); } }
export async function POST(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession();
    const d = z.object({ pin: z.string().optional(), code: z.string().optional(), action: z.enum(['verify','set','request-code']) }).parse(await req.json());
    const ip = getClientIp(req.headers);
    if (d.action === 'request-code') {
      const rl = await checkSharedRateLimit(`admin-pin-code:${clinicId}:${ip}`, 3, 15 * 60_000);
      if (!rl.ok) return NextResponse.json({ error: 'Too many code requests. Wait a few minutes.' }, { status: 429 });
      if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: 'Email sending is not set up. Ask QueueForClinic support to set the Doctor PIN.' }, { status: 503 });
      const clinicUser = await db.user.findFirst({ where: { clinicId, isActive: true, role: 'RECEPTIONIST' }, orderBy: { createdAt: 'asc' }, select: { email: true, name: true } });
      const code = await createAdminPinCode(clinicId);
      const sent = await sendPasswordCodeEmail({ to: clinicUser?.email || user.email, recipientName: clinicUser?.name || user.name, code, purpose: 'Doctor PIN' });
      if (!sent.sent) return NextResponse.json({ error: 'Could not send code email. Try again later.' }, { status: 502 });
      return NextResponse.json({ ok: true, message: 'Code sent to clinic Gmail. It expires in 10 minutes.' });
    }
    if (!d.pin || !isValidAdminPin(d.pin)) return NextResponse.json({ error: 'Doctor PIN must be 4-6 digits' }, { status: 400 });
    const existing = await getAdminPinHash(clinicId); let hash = existing;
    if (d.action === 'set') {
      const unlocked = await isAdminPinUnlocked(req, clinicId);
      const otpVerified = d.code ? await consumeAdminPinCode(clinicId, d.code) : false;
      if (!canTenantSetAdminPin({ hasPin: Boolean(existing), unlocked, otpVerified })) return NextResponse.json({ error: existing ? 'Enter current Doctor PIN or a code sent to clinic Gmail first' : 'Doctor PIN can only be set with a code sent to clinic Gmail, or by QueueForClinic support' }, { status: 403 });
      hash = await setAdminPin(clinicId, d.pin);
    } else {
      const rl = await checkSharedRateLimit(`admin-pin-verify:${clinicId}:${ip}`, 5, 15 * 60_000);
      if (!rl.ok) return NextResponse.json({ error: 'Too many PIN attempts. Wait 15 minutes.' }, { status: 429 });
      if (!(await verifyAdminPin(clinicId, d.pin))) return NextResponse.json({ error: 'Wrong Doctor PIN' }, { status: 403 });
    }
    const res = NextResponse.json({ ok: true, hasPin: true, unlocked: true });
    res.cookies.set(ADMIN_PIN_COOKIE, adminPinCookie(clinicId, hash!), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: ADMIN_PIN_UNLOCK_MS / 1000 });
    return res;
  } catch (e) { return apiError(e); }
}
