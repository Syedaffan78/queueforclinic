import { describe, expect, it } from 'vitest';
import { isSessionCurrent, sessionVersionFor } from './session-version';
import { buildContentSecurityPolicy } from './csp';
describe('session revocation after password change', () => {
  it('accepts current, rejects pre-reset and legacy tokens', () => {
    expect(isSessionCurrent(sessionVersionFor('hash-a'), 'hash-a')).toBe(true);
    expect(isSessionCurrent(sessionVersionFor('hash-a'), 'hash-b')).toBe(false);
    expect(isSessionCurrent(undefined, 'hash-a')).toBe(false);
    expect(isSessionCurrent('x'.repeat(32), 'hash-a')).toBe(false);
    expect(sessionVersionFor('hash-a')).not.toContain('hash-a');
  });
});
describe('CSP', () => {
  it('script-src nonce + strict-dynamic, no unsafe-inline/eval', () => {
    const script = buildContentSecurityPolicy('abc123').split(';').find((d) => d.trim().startsWith('script-src')) ?? '';
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain('unsafe-inline');
    expect(script).not.toContain('unsafe-eval');
  });
});
