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

/** Generates a cryptographically random ID for single-device session enforcement. */
export function newSessionId(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Verifies the token's sessionId matches the latest login recorded on the User row.
 * When `dbActiveSessionId` is null (pre-migration rows before first re-login), returns true.
 */
export function isActiveSessionMatch(
  tokenSessionId: unknown,
  dbActiveSessionId: string | null | undefined
): boolean {
  if (!dbActiveSessionId) return true;
  if (typeof tokenSessionId !== 'string' || !tokenSessionId) return false;
  const expected = Buffer.from(dbActiveSessionId);
  const actual = Buffer.from(tokenSessionId);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
