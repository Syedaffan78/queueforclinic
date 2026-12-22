import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('strict UI regressions', () => {
  it('delete hospital uses in-app modal, toast and inline error, never native confirm', () => {
    const page = read('../app/(shell)/superadmin/page.tsx');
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
  it('login has no intro overlay, only smooth clean form animation', () => {
    const page = read('../app/login/page.tsx');
    const css = read('../app/globals.css');
    expect(page).not.toContain('qfc-login-intro');
    expect(page).not.toContain('introDone');
    expect(page).toContain('Forgot password? Get a code on email');
    expect(page).not.toContain('autoFocus');
    expect(css).not.toContain('qfc-login-intro');
    expect(css).toContain('.qfc-login-rise{animation:qfc-login-fade .45s ease both}');
    expect(css).toContain('@media (prefers-reduced-motion:reduce){.qfc-login-logo,.qfc-login-rise,.qfc-login-success{animation:none}');
  });
  it('privacy/terms name clinic controller, processor and business contact, no personal contact', () => {
    const privacy = read('../app/privacy/page.tsx');
    const terms = read('../app/terms/page.tsx');
    for (const page of [privacy, terms]) {
      expect(page).toContain('hello@tasweekind.com');
      expect(page).toContain('data controller');
      expect(page).toContain('data processor');
      expect(page).not.toContain('markonestudio78');
      expect(page).not.toContain('affanff78');
    }
    expect(privacy).toContain('Contact and grievances');
  });

  it('patient self-booking removed, reception only, track kept', () => {
    const page = read('../app/book/[slug]/page.tsx');
    const queue = read('../app/api/public/queue/route.ts');
    const desk = read('../app/(shell)/app/desk/page.tsx');
    expect(page).toContain('Tokens are issued by reception only');
    expect(page).toContain('Track my token');
    expect(page).not.toContain('Get Token');
    expect(queue).toContain('status: 410');
    expect(queue).not.toContain("source: 'QR'");
    expect(desk).toContain('Patient Track');
    expect(desk).not.toContain('/book/');
  });

  it('superadmin Ultra coming soon, no duplicate add button, track wording', () => {
    const page = read('../app/(shell)/superadmin/page.tsx');
    const route = read('../app/api/superadmin/clinics/route.ts');
    expect(page).not.toContain('Add Hospital & Staff');
    expect(page).toContain('Ultra · ₹8,999/mo — Coming Soon');
    expect(page).toContain('value="ULTRA" disabled');
    expect(page).toContain('patient track link');
    expect(page).not.toContain('booking link');
    expect(route).toContain("v !== 'ULTRA'");
    expect(route).toContain('Ultra plan is coming soon');
  });
});
