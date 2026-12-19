import { describe, expect, it } from 'vitest';
import {
  generatePasswordCode,
  hashPasswordCode,
  isPasswordCodeExpired,
  passwordCodeMatches,
  PASSWORD_CODE_TTL_MS,
} from './password-reset';

describe('password reset codes', () => {
  it('generates 6-digit codes', () => {
    for (let i = 0; i < 50; i++) expect(generatePasswordCode()).toMatch(/^\d{6}$/);
  });

  it('hashes codes and matches only the right code for the right user', () => {
    const hash = hashPasswordCode('user-1', '123456');
    expect(hash).not.toContain('123456');
    expect(passwordCodeMatches('user-1', '123456', hash)).toBe(true);
    expect(passwordCodeMatches('user-1', '123457', hash)).toBe(false);
    expect(passwordCodeMatches('user-2', '123456', hash)).toBe(false);
  });

  it('expires after 10 minutes', () => {
    const issued = new Date('2026-12-19T10:00:00Z');
    const expiresAt = new Date(issued.getTime() + PASSWORD_CODE_TTL_MS);
    expect(isPasswordCodeExpired(expiresAt, new Date(issued.getTime() + 9 * 60_000))).toBe(false);
    expect(isPasswordCodeExpired(expiresAt, new Date(issued.getTime() + 10 * 60_000))).toBe(true);
  });
});
