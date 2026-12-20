import { describe, expect, it } from 'vitest';
import { canTenantSetAdminPin, isValidAdminPin } from '@/lib/admin-pin-policy';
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
