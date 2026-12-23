import crypto from 'node:crypto';
export function sessionVersionFor(passwordHash: string): string {
  return crypto.createHash('sha256').update(passwordHash).digest('base64url').slice(0, 32);
}
export function isSessionCurrent(tokenVersion: unknown, passwordHash: string): boolean {
  if (typeof tokenVersion !== 'string' || !tokenVersion) return false;
  const expected = Buffer.from(sessionVersionFor(passwordHash));
  const actual = Buffer.from(tokenVersion);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
