import crypto from 'node:crypto';
export const isValidAdminPin = (pin: string) => /^\d{4,6}$/.test(pin);
export const canTenantSetAdminPin = (o: { hasPin: boolean; unlocked: boolean; otpVerified: boolean }) => o.otpVerified || (o.hasPin && o.unlocked);
export const ADMIN_PIN_UNLOCK_MS = 30 * 60_000;
const sign = (clinicId: string, exp: number, hash: string, secret: string) => crypto.createHmac('sha256', secret).update(`${clinicId}.${exp}.${hash}`).digest('hex');
export function createAdminPinUnlockToken(clinicId: string, hash: string, secret: string, now = Date.now()) {
  const exp = now + ADMIN_PIN_UNLOCK_MS;
  return `${exp}.${sign(clinicId, exp, hash, secret)}`;
}
export function isAdminPinUnlockTokenValid(token: string, clinicId: string, hash: string, secret: string, now = Date.now()) {
  const [expRaw, sig = ''] = token.split('.');
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp <= now || exp > now + ADMIN_PIN_UNLOCK_MS) return false;
  const expected = sign(clinicId, exp, hash, secret);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
