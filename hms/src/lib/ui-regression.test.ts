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

  it('clinic login disables browser autofill and explains clinic Gmail', () => {
    const page = read('../app/login/page.tsx');
    expect(page).toContain("autoComplete={isClinicLogin ? 'off' : 'email'}");
    expect(page).toContain("autoComplete={isClinicLogin ? 'off' : 'current-password'}");
    expect(page).toContain('Use the clinic Gmail given for this hospital.');
  });
});
