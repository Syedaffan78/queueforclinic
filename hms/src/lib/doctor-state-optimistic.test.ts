import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { displayedDoctorState } from '@/lib/use-doctor-state';

const read = (p: string) => readFileSync(p, 'utf8');

describe('optimistic doctor status tap', () => {
  it('tapped value displays instantly, other doctors unaffected', () => {
    const pending = { doctorId: 'd1', value: 'ward', seq: 1 };
    expect(displayedDoctorState({ id: 'd1', doctorState: 'in' }, pending)).toBe('ward');
    expect(displayedDoctorState({ id: 'd2', doctorState: 'break' }, pending)).toBe('break');
    expect(displayedDoctorState({ id: 'd1', doctorState: 'in' }, null)).toBe('in');
  });

  it('override clears only after refetch, rolls back on error, taps serialized', () => {
    const hook = read('src/lib/use-doctor-state.ts');
    expect(hook).toContain('setPending(vars);');
    expect(hook).toContain('await qc.cancelQueries');
    expect(hook).toContain('chainRef.current.then(run, run)');
    const success = hook.slice(hook.indexOf('onSuccess'));
    expect(success.indexOf('await qc.invalidateQueries')).toBeLessThan(
      success.indexOf('setPending(null)')
    );
    expect(hook).toContain('if (vars.seq === seqRef.current) setPending(null);');
    expect(hook).toContain("action: 'DOCTOR_STATE'");
    // Failed save restores the pre-tap value in cache directly, without
    // depending on the recovery refetch succeeding.
    expect(hook).toContain('return { previous };');
    const err = hook.slice(hook.indexOf('onError'), hook.indexOf('onSuccess'));
    expect(err).toContain('context?.previous !== undefined');
    expect(err).toContain('doctorState: context.previous!');
    expect(err.indexOf('setQueryData')).toBeLessThan(err.indexOf('invalidateQueries'));
  });

  it('desk + doctor chips use optimistic tap, not server-wait mutation', () => {
    for (const page of ['src/app/(shell)/app/desk/page.tsx', 'src/app/(shell)/app/doctor/page.tsx']) {
      const ui = read(page);
      expect(ui).toContain('useDoctorState(shift,');
      expect(ui).toContain('doctorStateTap.setDoctorState(');
      expect(ui).toContain('doctorStateTap.stateFor(');
      expect(ui).toContain('aria-pressed={doctorStateTap.stateFor(');
      expect(ui).not.toContain("action: 'DOCTOR_STATE',\n                      doctorId:");
    }
    expect(read('src/app/(shell)/app/desk/page.tsx')).toContain("useDoctorState(shift, 'desk')");
    expect(read('src/app/(shell)/app/doctor/page.tsx')).toContain("useDoctorState(shift, 'doctor')");
  });

  it('patient page polls every 1s, terminal states still stop polling', () => {
    const track = read('src/app/(shell)/track/[slug]/page.tsx');
    expect(track).toContain('return query.state.error && !d ? false : 1000;');
    expect(track).toContain("if (mine && (mine.s === 'DONE' || mine.s === 'CANCELLED')) return false;");
    expect(track).toContain('if (d?.clinicPaused || d?.expired) return false;');
  });
});
