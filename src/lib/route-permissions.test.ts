import { describe, expect, it } from 'vitest';
import routePermissions from './route-permissions.json';

describe('role-based route permissions', () => {
  it('isolates SUPER_ADMIN from clinic workspace routes', () => {
    expect(routePermissions.SUPER_ADMIN).toEqual(['/superadmin']);
  });

  it('prevents RECEPTIONIST from accessing doctor, patient, billing, analytics, or settings routes', () => {
    const rec = routePermissions.RECEPTIONIST;
    expect(rec).toContain('/app/desk');
    for (const restricted of ['/app/doctor', '/app/patients', '/app/billing', '/app/analytics', '/app/settings', '/superadmin']) {
      expect(rec).not.toContain(restricted);
    }
  });

  it('grants DOCTOR access to clinical and admin workspace routes but not superadmin', () => {
    const doc = routePermissions.DOCTOR;
    for (const allowed of ['/app/dashboard', '/app/desk', '/app/doctor', '/app/patients', '/app/billing', '/app/analytics', '/app/settings']) {
      expect(doc).toContain(allowed);
    }
    expect(doc).not.toContain('/superadmin');
  });
});
