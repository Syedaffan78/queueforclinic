import { describe, expect, it } from 'vitest';
import routePermissions from './route-permissions.json';

describe('route-permissions.json RBAC alignment', () => {
  const byPath = new Map(routePermissions.routes.map((r) => [r.path, r]));

  it('keeps /superadmin strictly SUPER_ADMIN only', () => {
    expect(byPath.get('/superadmin')?.roles).toEqual(['SUPER_ADMIN']);
  });

  it('lets both Doctor and Receptionist access shared desk, patients, counter billing, and account pages', () => {
    for (const p of ['/app/dashboard', '/app/desk', '/app/patients', '/app/billing', '/app/plan', '/app/change-password']) {
      const roles = byPath.get(p)?.roles ?? [];
      expect(roles).toContain('DOCTOR');
      expect(roles).toContain('RECEPTIONIST');
      expect(roles).not.toContain('SUPER_ADMIN');
    }
  });

  it('blocks Receptionist from all Doctor-only pages', () => {
    for (const p of ['/app/doctor', '/app/analytics', '/app/settings']) {
      const roles = byPath.get(p)?.roles ?? [];
      expect(roles).toContain('DOCTOR');
      expect(roles).not.toContain('RECEPTIONIST');
      expect(roles).not.toContain('SUPER_ADMIN');
    }
  });

  it('requires Pro/Ultra reports plan on billing and analytics', () => {
    expect(byPath.get('/app/billing')?.requiresReportsPlan).toBe(true);
    expect(byPath.get('/app/analytics')?.requiresReportsPlan).toBe(true);
  });
});
