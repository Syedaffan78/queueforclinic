import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { effectiveDoctorState } from '@/lib/domain';

const read = (p: string) => readFileSync(p, 'utf8');

describe('pilot fix 1-4', () => {
  it('session lasts 30 days, sliding refresh hourly', () => {
    expect(read('src/lib/auth.ts')).toContain('maxAge: 30 * 24 * 3600, updateAge: 3600');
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
    expect(read('src/lib/use-permissions.ts')).toContain("href === '/app/doctor') return isDoctorRole");
    expect(read('src/app/api/queue/route.ts')).toContain("console') === 'doctor' && user.role === 'RECEPTIONIST'");
  });
});
