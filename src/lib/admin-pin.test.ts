import { describe, expect, it } from 'vitest';
import { ADMIN_PIN_UNLOCK_MS, canTenantSetAdminPin, createAdminPinUnlockToken, isAdminPinUnlockTokenValid, isValidAdminPin } from '@/lib/admin-pin-policy';
import { readFileSync } from 'node:fs';
const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
describe('Doctor PIN first-set gate', () => {
  it('receptionist cannot claim first PIN without clinic Gmail code', () => {
    expect(canTenantSetAdminPin({ hasPin: false, unlocked: false, otpVerified: false })).toBe(false);
    expect(canTenantSetAdminPin({ hasPin: false, unlocked: true, otpVerified: false })).toBe(false);
  });
  it('clinic Gmail code allows first set and reset', () => {
    expect(canTenantSetAdminPin({ hasPin: false, unlocked: false, otpVerified: true })).toBe(true);
    expect(canTenantSetAdminPin({ hasPin: true, unlocked: false, otpVerified: true })).toBe(true);
  });
  it('existing PIN change needs unlocked session or code', () => {
    expect(canTenantSetAdminPin({ hasPin: true, unlocked: false, otpVerified: false })).toBe(false);
    expect(canTenantSetAdminPin({ hasPin: true, unlocked: true, otpVerified: false })).toBe(true);
  });
  it('validates PIN shape', () => { expect(isValidAdminPin('1234')).toBe(true); expect(isValidAdminPin('123456')).toBe(true); expect(isValidAdminPin('123')).toBe(false); expect(isValidAdminPin('12a4')).toBe(false); });
});

describe('Doctor PIN unlock expiry and reset', () => {
  const now = 1_700_000_000_000;
  it('unlock expires after 30 minutes', () => {
    const token = createAdminPinUnlockToken('clinic1', 'hash-old', 'secret', now);
    expect(isAdminPinUnlockTokenValid(token, 'clinic1', 'hash-old', 'secret', now + ADMIN_PIN_UNLOCK_MS - 1)).toBe(true);
    expect(isAdminPinUnlockTokenValid(token, 'clinic1', 'hash-old', 'secret', now + ADMIN_PIN_UNLOCK_MS)).toBe(false);
  });
  it('reset invalidates old unlock, new PIN unlock works', () => {
    const oldToken = createAdminPinUnlockToken('clinic1', 'hash-old', 'secret', now);
    const newToken = createAdminPinUnlockToken('clinic1', 'hash-new', 'secret', now);
    expect(isAdminPinUnlockTokenValid(oldToken, 'clinic1', 'hash-new', 'secret', now)).toBe(false);
    expect(isAdminPinUnlockTokenValid(newToken, 'clinic1', 'hash-new', 'secret', now)).toBe(true);
    expect(isAdminPinUnlockTokenValid(newToken, 'clinic2', 'hash-new', 'secret', now)).toBe(false);
  });
});
describe('Doctor login private data locks', () => {
  it('patient delete, lookup history, and revenue dashboard are Doctor-login locked', () => {
    expect(read('../components/layout/AppShell.tsx')).toContain("'/app/patients'");
    const patientsRoute = read('../app/api/patients/route.ts');
    // DELETE remains strictly Doctor-only; GET/POST are allowed for Receptionist.
    expect(patientsRoute.slice(patientsRoute.indexOf('export async function DELETE'))).toContain('requireDoctor');
    expect(read('../app/api/patients/lookup/route.ts')).toContain('isDoctorRole');
    expect(read('../app/api/dashboard/route.ts')).toContain('Doctor login only');
    const dashboard = read('../app/api/dashboard/route.ts');
    expect(dashboard).toContain('pinUnlocked');
    expect(dashboard).toContain('db.invoice.aggregate');
    expect(dashboard).toContain('Collected Today');
  });
});
