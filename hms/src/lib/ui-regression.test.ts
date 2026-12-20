import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('strict UI regressions', () => {
  it('delete hospital uses in-app modal, toast and inline error, never native confirm', () => {
    const page = read('../app/superadmin/page.tsx');
    expect(page).not.toContain('window.confirm');
    expect(page).toContain('setDeleteTarget({ id: selected.id, name: selected.name })');
    expect(page).toContain('Delete permanently');
    expect(page).toContain('role="alert"');
    expect(page).toContain('toast.success(`${name} deleted`)');
    expect(page).toContain('toast.error(err.message)');
    expect(page).toContain("method: 'DELETE'");
  });

  it('delete hospital ensures runtime PIN tables before transaction, no swallowed raw errors', () => {
    const route = read('../app/api/superadmin/clinics/route.ts');
    const ensureAt = route.indexOf('await ensureAdminPinTables();');
    const txAt = route.indexOf('await db.$transaction', ensureAt);
    expect(ensureAt).toBeGreaterThan(-1);
    expect(txAt).toBeGreaterThan(ensureAt);
    expect(route).not.toContain('ClinicAdminPinCode" WHERE "clinicId"=$1`, clinicId).catch');
    expect(route).not.toContain('ClinicAdminPin" WHERE "clinicId"=$1`, clinicId).catch');
  });

  it('clinic login disables browser autofill and explains clinic Gmail', () => {
    const page = read('../app/login/page.tsx');
    expect(page).toContain("autoComplete={isClinicLogin ? 'off' : 'email'}");
    expect(page).toContain("autoComplete={isClinicLogin ? 'off' : 'current-password'}");
    expect(page).toContain('Use the clinic Gmail given for this hospital.');
  });
  it('login intro is full-page green, centred logo, then clean form with no overlap transforms', () => {
    const page = read('../app/login/page.tsx');
    const css = read('../app/globals.css');
    expect(page).toContain('qfc-login-intro fixed inset-0 z-40 flex items-center justify-center bg-[#047857]');
    expect(page).toContain('Forgot password? Get a code on email');
    expect(page).not.toContain('autoFocus');
    expect(css).toContain('@keyframes qfc-login-intro-logo');
    expect(css).toContain('translateY(calc(-50vh + 112px)) scale(.57)');
    expect(css).not.toContain('qfc-login-rise{animation:qfc-login-rise');
    expect(css).toContain('@media (prefers-reduced-motion:reduce){.qfc-login-intro{display:none}');
  });
});
