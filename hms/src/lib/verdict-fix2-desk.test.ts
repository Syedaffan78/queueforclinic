import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';

const authMock = vi.fn();
const findUniqueMock = vi.fn();
const clinicFindUniqueMock = vi.fn();
const clinicModuleFindManyMock = vi.fn();
const rolePermissionFindManyMock = vi.fn();
const userPermissionFindManyMock = vi.fn();

vi.mock('@/lib/auth', () => ({ auth: () => authMock() }));
vi.mock('@/lib/db', () => ({
  db: {
    user: { findUnique: (...args: unknown[]) => findUniqueMock(...args) },
    clinic: { findUnique: (...args: unknown[]) => clinicFindUniqueMock(...args) },
    clinicModule: { findMany: (...args: unknown[]) => clinicModuleFindManyMock(...args) },
    rolePermission: { findMany: (...args: unknown[]) => rolePermissionFindManyMock(...args) },
    userPermission: { findMany: (...args: unknown[]) => userPermissionFindManyMock(...args) },
  },
}));

import {
  getEffectivePermissions,
  isDoctorRole,
  isReceptionDoctorOnlyModule,
  requireTenantSession,
} from '@/lib/guard';
import { sessionVersionFor } from '@/lib/session-version';

const read = (f: string) => fs.readFileSync(f, 'utf8');

function dbUser(role: string) {
  return {
    id: 'user-a',
    email: 'desk@clinic-a.example',
    name: 'Desk A',
    role,
    clinicId: 'clinic-a',
    isActive: true,
    passwordHash: 'hash-a',
    clinic: {
      id: 'clinic-a',
      slug: 'clinic-a',
      status: 'ACTIVE',
      renewsAt: new Date(Date.now() + 30 * 24 * 3600_000),
      graceDays: 3,
      modules: [{ enabled: true }],
      // Stale rows claiming reception can do everything.
      rolePermissions: [
        { role: 'RECEPTIONIST', canRead: true, canCreate: true, canUpdate: true, canDelete: true },
      ],
    },
    userPermissions: [{ canRead: true, canCreate: true, canUpdate: true, canDelete: true }],
  };
}

describe('verdict fix2 desk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { id: 'user-a', tokenVersion: sessionVersionFor('hash-a') } });
  });

  it('4 desk shows a single phone error (form-level, inline suppressed)', () => {
    const desk = read('src/app/(shell)/app/desk/page.tsx');
    const phone = read('src/components/ui/phone-input.tsx');
    // Desk opts out of the inline copy and keeps the one form error.
    expect(desk).toContain('showValidationMessage={false}');
    expect(desk).toContain(
      "'Please enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).'"
    );
    expect(desk).toContain('{formError && <p');
    // Editing the number clears the stale phone form error.
    expect(desk).toContain("if (formError.includes('mobile number')) setFormError('')");
    // Invalid-number error is behind the opt-out (single form error on the
    // desk); the digits-remaining hint always shows while typing.
    expect(phone).toContain('showValidationMessage = true');
    expect(phone).toContain('{digits.length > 0 && !isTenDigits && (');
    expect(phone).toContain('remaining)');
    expect(phone).toContain('{showValidationMessage && isInvalidTen && (');
  });

  it('6 migration clears reception Billing/Settings flags, data-safe', () => {
    const sql = read(
      'prisma/migrations/20261223_clear_reception_doctor_only_permissions/migration.sql'
    );
    expect(sql).toContain('UPDATE "RolePermission"');
    expect(sql).toContain('UPDATE "UserPermission"');
    expect(sql.match(/'RECEPTIONIST'/g)).toHaveLength(2);
    expect(sql.match(/\('OPD_BILLING', 'SETTINGS'\)/g)).toHaveLength(2);
    for (const flag of ['canRead', 'canCreate', 'canUpdate', 'canDelete']) {
      expect(sql.match(new RegExp(`"${flag}" = false`, 'g'))).toHaveLength(2);
    }
    // No destructive statements, and the desk queue flag is untouched.
    expect(sql).not.toMatch(/\b(DELETE|DROP|TRUNCATE)\b/i);
    expect(sql).not.toContain("'OPD_QUEUE'");
  });

  it('6 server refuses reception Billing/Settings even with stale true flags', async () => {
    expect(isReceptionDoctorOnlyModule('RECEPTIONIST', 'OPD_BILLING')).toBe(true);
    expect(isReceptionDoctorOnlyModule('RECEPTIONIST', 'SETTINGS')).toBe(true);
    expect(isReceptionDoctorOnlyModule('RECEPTIONIST', 'OPD_QUEUE')).toBe(false);
    expect(isReceptionDoctorOnlyModule('DOCTOR', 'OPD_BILLING')).toBe(false);

    findUniqueMock.mockResolvedValue(dbUser('RECEPTIONIST'));
    await expect(requireTenantSession('OPD_BILLING', 'canRead')).rejects.toMatchObject({
      status: 403,
    });
    await expect(requireTenantSession('SETTINGS', 'canUpdate')).rejects.toMatchObject({
      status: 403,
    });
    // Desk queue access is unaffected.
    await expect(requireTenantSession('OPD_QUEUE', 'canRead')).resolves.toMatchObject({
      clinicId: 'clinic-a',
    });

    // Effective permissions never advertise the doctor-only modules.
    clinicFindUniqueMock.mockResolvedValue({ plan: 'PRO' });
    clinicModuleFindManyMock.mockResolvedValue([
      { moduleKey: 'OPD_QUEUE', enabled: true },
      { moduleKey: 'OPD_BILLING', enabled: true },
      { moduleKey: 'SETTINGS', enabled: true },
    ]);
    const stale = { canRead: true, canCreate: true, canUpdate: true, canDelete: true };
    rolePermissionFindManyMock.mockResolvedValue([
      { moduleKey: 'OPD_QUEUE', ...stale },
      { moduleKey: 'OPD_BILLING', ...stale },
      { moduleKey: 'SETTINGS', ...stale },
    ]);
    userPermissionFindManyMock.mockResolvedValue([]);
    const perms = await getEffectivePermissions('clinic-a', 'RECEPTIONIST', 'user-a');
    for (const key of ['OPD_BILLING', 'SETTINGS']) {
      expect(perms.find((p) => p.moduleKey === key)).toMatchObject({
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      });
    }
    expect(perms.find((p) => p.moduleKey === 'OPD_QUEUE')?.canRead).toBe(true);
  });

  it('7 timings editor gates on the doctor role the API accepts', async () => {
    const desk = read('src/app/(shell)/app/desk/page.tsx');
    expect(desk).toContain(
      "const canUpdateTimings = isDoctorRole && can('SETTINGS', 'canUpdate')"
    );
    expect(desk).not.toContain('isClinicAdmin');
    const perms = read('src/lib/use-permissions.ts');
    expect(perms).toContain(
      "const isDoctorRole = role === 'DOCTOR' || role === 'CLINIC_ADMIN'"
    );
    // Same roles the settings API accepts via requireDoctor.
    expect(isDoctorRole('DOCTOR')).toBe(true);
    expect(isDoctorRole('CLINIC_ADMIN')).toBe(true);
    expect(isDoctorRole('RECEPTIONIST')).toBe(false);
    const api = read('src/app/api/settings/route.ts');
    const shift = api.slice(
      api.indexOf("d.kind === 'SHIFT_TIMINGS'"),
      api.indexOf("d.kind === 'CLINIC'")
    );
    expect(shift).toContain('requireDoctor(user)');

    findUniqueMock.mockResolvedValue(dbUser('DOCTOR'));
    await expect(requireTenantSession('SETTINGS', 'canUpdate')).resolves.toMatchObject({
      clinicId: 'clinic-a',
    });
    findUniqueMock.mockResolvedValue(dbUser('RECEPTIONIST'));
    await expect(requireTenantSession('SETTINGS', 'canUpdate')).rejects.toMatchObject({
      status: 403,
    });
  });
});
