import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy } from '@/lib/csp';

describe('nonce CSP deployment guard', () => {
  it('uses nonce + strict-dynamic and never script unsafe-inline', () => {
    const csp = buildContentSecurityPolicy('abc123');
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });
  it('middleware sets per-request nonce and config has no static CSP', () => {
    const middleware = readFileSync(new URL('../middleware.ts', import.meta.url), 'utf8');
    const config = readFileSync(new URL('../../next.config.ts', import.meta.url), 'utf8');
    const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
    expect(middleware).toContain('buildContentSecurityPolicy(nonce)');
    expect(middleware).toContain("requestHeaders.set('x-nonce', nonce)");
    expect(config).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(layout).toContain("export const dynamic = 'force-dynamic'");
  });
});
