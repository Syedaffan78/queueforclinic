import { createHash, randomInt, timingSafeEqual } from 'crypto';

export const PASSWORD_CODE_TTL_MS = 10 * 60_000;
export const PASSWORD_CODE_MAX_ATTEMPTS = 5;

export function generatePasswordCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Store only this hash in DB. Peppered with AUTH_SECRET so a DB leak alone cannot brute-force 6 digits offline easily. */
export function hashPasswordCode(userId: string, code: string): string {
  const pepper = process.env.AUTH_SECRET || ''; if (!pepper && process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET must be configured in production');
  return createHash('sha256').update(`${pepper}:${userId}:${code}`).digest('hex');
}

export function passwordCodeMatches(userId: string, code: string, storedHash: string): boolean {
  const a = Buffer.from(hashPasswordCode(userId, code));
  const b = Buffer.from(storedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isPasswordCodeExpired(expiresAt: Date, now = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}
