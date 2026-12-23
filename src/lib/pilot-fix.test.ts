import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { effectiveDoctorState } from '@/lib/domain';

const read = (p: string) => readFileSync(p, 'utf8');

describe('pilot fix 1-4', () => {
  it('session lasts 30 days and rolls via keepalive ping', () => {
    expect(read('src/lib/auth.ts')).toContain('maxAge: 30 * 24 * 3600, updateAge: 3600');
    const providers = read('src/components/providers.tsx');
    expect(providers).toContain("fetch('/api/auth/session'");
    expect(providers).toContain('SessionKeepAlive');
    expect(providers).toContain('30 * 60 * 1000');
  });
  it('doctor status resets daily', () => {
    expect(effectiveDoctorState('ward', '2026-12-22', '2026-12-23')).toBe('not-started');
    expect(effectiveDoctorState('ward', '2026-12-23', '2026-12-23')).toBe('ward');
    expect(effectiveDoctorState('in', null, '2026-12-23')).toBe('not-started');
    expect(read('src/app/api/queue/route.ts')).toContain('doctorStateDateKey: dateKey');
  });
  it('Call specific holds inside patient, never Done', () => {
    const src = read('src/app/api/queue/route.ts');
    const block = src.slice(src.indexOf("d.action === 'CALL_SPECIFIC'"), src.indexOf('const doctorScopeWhere'));
    expect(block).toContain("data: { status: 'SKIPPED' }");
    expect(block).not.toContain("status: 'DONE'");
  });
  it('reception cannot open doctor console UI or API', () => {
    const perms = JSON.parse(read('src/lib/route-permissions.json'));
    const doctorRoute = perms.routes.find((r: { path: string }) => r.path === '/app/doctor');
    expect(doctorRoute.roles).toContain('DOCTOR');
    expect(doctorRoute.roles).not.toContain('RECEPTIONIST');
    expect(read('src/lib/use-permissions.ts')).toContain('route-permissions.json');
    expect(read('src/app/api/queue/route.ts')).toContain("console') === 'doctor' && user.role === 'RECEPTIONIST'");
  });
  it('plain Call next holds inside patient, only explicit Done completes', () => {
    const src = read('src/app/api/queue/route.ts');
    const block = src.slice(src.indexOf("'DONE_AND_CALL_NEXT') && d.doctorId"), src.indexOf("'HOLD_AND_CALL_NEXT' && d.doctorId"));
    expect(block).toContain("d.action === 'DONE_AND_CALL_NEXT'");
    expect(block).toContain("status: 'SKIPPED'");
    for (const page of ['src/app/(shell)/app/desk/page.tsx', 'src/app/(shell)/app/doctor/page.tsx']) {
      const ui = read(page);
      expect(ui).toContain('Call next (hold inside)');
      expect(ui).toContain("action: 'DONE_AND_CALL_NEXT'");
      expect(ui).not.toContain("t.status === 'SERVING') return { ...t, status: 'DONE' }");
    }
  });
  it('doctor console actions API-guarded, desk actions allowed for reception', () => {
    const src = read('src/app/api/queue/route.ts');
    expect(src).toContain("console: z.enum(['desk', 'doctor']).optional()");
    expect(src).toContain("d.console === 'doctor' && user.role === 'RECEPTIONIST'");
    expect(read('src/app/(shell)/app/doctor/page.tsx')).toContain("console: 'doctor'");
    expect(read('src/app/(shell)/app/desk/page.tsx')).toContain("console: 'desk'");
  });
});
