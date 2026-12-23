import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { isLeadsSyncAuthorized, toLeadsSyncClinic } from './leads-sync';

const SECRET = 'x'.repeat(48);

describe('leads-sync auth', () => {
  it('accepts exact bearer secret', () => {
    expect(isLeadsSyncAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it('rejects wrong, missing, short-secret and non-bearer', () => {
    expect(isLeadsSyncAuthorized(`Bearer ${'y'.repeat(48)}`, SECRET)).toBe(false);
    expect(isLeadsSyncAuthorized(null, SECRET)).toBe(false);
    expect(isLeadsSyncAuthorized(`Bearer ${SECRET}`, undefined)).toBe(false);
    expect(isLeadsSyncAuthorized('Bearer short', 'short')).toBe(false);
    expect(isLeadsSyncAuthorized(SECRET, SECRET)).toBe(false);
  });
});

describe('leads-sync payload', () => {
  it('exposes only name/slug/plan/status/renewal', () => {
    const out = toLeadsSyncClinic({
      name: 'Global Hospital',
      slug: 'global-hospital',
      plan: 'BASIC',
      status: 'ACTIVE',
      renewsAt: new Date('2027-01-23T00:00:00Z'),
    });
    expect(Object.keys(out).sort()).toEqual(['name', 'plan', 'renewsAt', 'slug', 'status']);
    expect(out.status).toBe('active');
    expect(toLeadsSyncClinic({ name: 'A', slug: 'a', plan: 'PRO', status: 'SUSPENDED', renewsAt: new Date() }).status).toBe('paused');
  });
  it('route selects no sensitive fields and audits + rate-limits', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/leads-sync/clinics/route.ts'), 'utf8');
    for (const banned of ['phone:', 'email:', 'passwordHash', 'upiId', 'patients:', 'invoices:']) {
      expect(route).not.toContain(banned);
    }
    expect(route).toContain('select: { name: true, slug: true, plan: true, status: true, renewsAt: true }');
    expect(route).toContain('checkSharedRateLimit');
    expect(route).toContain('LEADS_SYNC_READ');
    expect(route).toContain('no-store');
  });
});
