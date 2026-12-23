import { describe, expect, it } from 'vitest';
import fs from 'fs';
import {
  DEFAULT_DOCTOR_STATUS_OPTIONS,
  doctorActivityLabel,
  doctorStateBanner,
  enabledDoctorStatusOptions,
  isDoctorStatusEnabled,
  normalizeDoctorStatusOptions,
  trackHeroState,
  trackWaitSuppressed,
} from './domain';

const read = (f: string) => fs.readFileSync(f, 'utf8');

describe('doctor status options defaults + normalize', () => {
  it('defaults: In OPD / In Ward / On Break / Not Started on, legacy paused/out on, away off', () => {
    expect(DEFAULT_DOCTOR_STATUS_OPTIONS).toEqual([
      { value: 'in', label: 'In OPD', enabled: true },
      { value: 'ward', label: 'In Ward', enabled: true },
      { value: 'break', label: 'On Break', enabled: true },
      { value: 'not-started', label: 'Not Started', enabled: true },
      { value: 'paused', label: 'Paused', enabled: true },
      { value: 'away', label: 'Away', enabled: false },
      { value: 'out', label: 'Out', enabled: true },
    ]);
    expect(normalizeDoctorStatusOptions(null)).toEqual(DEFAULT_DOCTOR_STATUS_OPTIONS);
    expect(normalizeDoctorStatusOptions('junk')).toEqual(DEFAULT_DOCTOR_STATUS_OPTIONS);
    expect(normalizeDoctorStatusOptions([])).toEqual(DEFAULT_DOCTOR_STATUS_OPTIONS);
  });

  it('ward disabled + custom label kept, missing options filled, order canonical', () => {
    const out = normalizeDoctorStatusOptions([
      { value: 'break', label: '  Tea Break  ', enabled: true },
      { value: 'ward', label: 'In OT', enabled: false },
    ]);
    expect(out.map((o) => o.value)).toEqual([
      'in',
      'ward',
      'break',
      'not-started',
      'paused',
      'away',
      'out',
    ]);
    expect(out.find((o) => o.value === 'ward')).toEqual({
      value: 'ward',
      label: 'In OT',
      enabled: false,
    });
    expect(out.find((o) => o.value === 'break')?.label).toBe('Tea Break');
    expect(out.find((o) => o.value === 'not-started')?.enabled).toBe(true);
    expect(isDoctorStatusEnabled(out, 'ward')).toBe(false);
    expect(isDoctorStatusEnabled(out, 'in')).toBe(true);
    expect(enabledDoctorStatusOptions(out).map((o) => o.value)).not.toContain('ward');
  });

  it('in can never be disabled; unknown/duplicate/blank-label input is cleaned', () => {
    const out = normalizeDoctorStatusOptions([
      { value: 'in', label: '', enabled: false },
      { value: 'ward', label: 'First', enabled: false },
      { value: 'ward', label: 'Second', enabled: true },
      { value: 'lunch', label: 'Lunch', enabled: true },
      { value: 'out', label: 'x'.repeat(60), enabled: true },
    ]);
    expect(out.find((o) => o.value === 'in')).toEqual({
      value: 'in',
      label: 'In OPD',
      enabled: true,
    });
    expect(out.find((o) => o.value === 'ward')?.label).toBe('First');
    expect(out).toHaveLength(7);
    expect(out.find((o) => o.value === 'out')?.label).toHaveLength(40);
    expect(isDoctorStatusEnabled(out, 'lunch')).toBe(false);
  });

  it('accepts a map shape too', () => {
    const out = normalizeDoctorStatusOptions({ ward: false, away: { enabled: true } });
    expect(out.find((o) => o.value === 'ward')?.enabled).toBe(false);
    expect(out.find((o) => o.value === 'away')?.enabled).toBe(true);
  });
});

describe('patient label/banner for ward + not-started', () => {
  it('labels, with custom clinic label winning', () => {
    expect(doctorActivityLabel('ward')).toBe('In Ward');
    expect(doctorActivityLabel('not-started')).toBe('Not Started');
    expect(doctorActivityLabel('in')).toBe('In OPD');
    expect(doctorActivityLabel('break')).toBe('On Break');
    expect(doctorActivityLabel('paused')).toBe('Queue Paused');
    expect(doctorActivityLabel('away')).toBe('Away');
    expect(doctorActivityLabel('out')).toBe('Out');
    const custom = normalizeDoctorStatusOptions([{ value: 'ward', label: 'In OT', enabled: true }]);
    expect(doctorActivityLabel('ward', custom)).toBe('In OT');
  });

  it('banners in plain words, null when in OPD', () => {
    expect(doctorStateBanner('ward', 'Dr Demo')).toContain('in the ward');
    expect(doctorStateBanner('not-started', 'Dr Demo')).toContain('not started');
    expect(doctorStateBanner('in', 'Dr Demo')).toBeNull();
    const custom = normalizeDoctorStatusOptions([{ value: 'ward', label: 'In OT', enabled: true }]);
    expect(doctorStateBanner('ward', 'Dr Demo', custom)).toContain('In OT');
    // legacy states unchanged
    expect(doctorStateBanner('paused', 'Dr Demo')).toContain('paused');
    expect(doctorStateBanner('away', 'Dr Demo')).toContain('away');
    expect(doctorStateBanner('out', 'Dr Demo')).toContain('out');
  });

  it('hero + wait suppression treat ward/not-started as not seeing patients', () => {
    const ward = trackHeroState({
      servingToken: null,
      waitingCount: 3,
      seenToday: 0,
      doctorState: 'ward',
      doctorName: 'Dr Demo',
    });
    expect(ward.big).toBe('In Ward');
    const ns = trackHeroState({
      servingToken: null,
      waitingCount: 3,
      seenToday: 0,
      doctorState: 'not-started',
      doctorName: 'Dr Demo',
    });
    expect(ns.big).toBe('Not Started');
    expect(trackWaitSuppressed('ward', false)).toBe(true);
    expect(trackWaitSuppressed('not-started', false)).toBe(true);
    expect(trackWaitSuppressed('in', false)).toBe(false);
  });
});

describe('wiring: schema, migration, APIs, buttons', () => {
  it('Clinic.doctorStatusOptions Json default + migration SQL', () => {
    const schema = read('prisma/schema.prisma');
    expect(schema).toContain('doctorStatusOptions Json');
    expect(schema).toContain('\\"value\\":\\"ward\\",\\"label\\":\\"In Ward\\"');
    const migration = read(
      'prisma/migrations/20261223_doctor_status_options/migration.sql'
    );
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS "doctorStatusOptions" JSONB');
    expect(migration).toContain('"value":"not-started","label":"Not Started"');
  });

  it('queue API accepts ward/not-started, rejects disabled, returns options', () => {
    const q = read('src/app/api/queue/route.ts');
    expect(q).toContain(
      "z.enum(['in', 'ward', 'break', 'not-started', 'paused', 'away', 'out'])"
    );
    expect(q).toContain('isDoctorStatusEnabled(clinic.doctorStatusOptions, d.doctorState)');
    expect(q).toContain('is disabled for this clinic');
    expect(q).toContain('normalizeDoctorStatusOptions(clinic.doctorStatusOptions)');
  });

  it('superadmin PATCH saves normalized options; UI has toggles + label edit', () => {
    const api = read('src/app/api/superadmin/clinics/route.ts');
    expect(api).toContain('doctorStatusOptions: z');
    expect(api).toContain('normalizeDoctorStatusOptions(d.doctorStatusOptions)');
    const page = read('src/app/(shell)/superadmin/page.tsx');
    expect(page).toContain('Doctor status options');
    expect(page).toContain('Turn off In Ward if this clinic has no ward');
    expect(page).toContain('Save status options');
    expect(page).toContain('updateStatusOption(opt.value, { enabled: checked })');
    expect(page).toContain('updateStatusOption(opt.value, { label: e.target.value })');
  });

  it('public queue returns options + track label/banner', () => {
    const pub = read('src/app/api/public/queue/route.ts');
    expect(pub).toContain('doctorStatusOptions: true');
    expect(pub).toContain('doctorStatusOptions,');
    expect(pub).toContain('doctorStatusLabel: doctorActivityLabel(');
    expect(pub).toContain('doctorStatusBanner: doctorStateBanner(');
  });

  it('desk + doctor buttons come from clinic options, no hardcoded DOC_STATES', () => {
    for (const f of ['src/app/(shell)/app/desk/page.tsx', 'src/app/(shell)/app/doctor/page.tsx']) {
      const page = read(f);
      expect(page).not.toContain('DOC_STATES');
      expect(page).toContain('normalizeDoctorStatusOptions(data?.clinic?.doctorStatusOptions)');
      expect(page).toContain('docStates.map((st)');
      expect(page).toContain('disabled={!st.enabled}'); // optimistic tap: not blocked while PATCH in flight
    }
  });
});
