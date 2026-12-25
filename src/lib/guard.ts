import type { ModuleKey, UserRole } from '@prisma/client';
import { auth, type SessionUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasReportsPlan, isClinicPaused, type PermissionAction } from '@/lib/domain';
import { isActiveSessionMatch, isSessionCurrent } from '@/lib/session-version';

export class AuthError extends Error {
  constructor(
    message: string,
    public status: number = 401
  ) {
    super(message);
  }
}

export async function requireSession(): Promise<SessionUser> {
  const session = await auth();
  const tokenUser = session?.user as unknown as SessionUser | undefined;
  if (!tokenUser?.id) throw new AuthError('Unauthorized', 401);

  const dbUser = await db.user.findUnique({
    where: { id: tokenUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      clinicId: true,
      isActive: true,
      passwordHash: true,
      activeSessionId: true,
      clinic: { select: { slug: true } },
    },
  });
  if (!dbUser || !dbUser.isActive) {
    throw new AuthError('Account is inactive or no longer exists', 401);
  }
  if (!isSessionCurrent(tokenUser.tokenVersion, dbUser.passwordHash)) {
    throw new AuthError('Session revoked. Sign in again.', 401);
  }
  if (!isActiveSessionMatch(tokenUser.sessionId, dbUser.activeSessionId)) {
    throw new AuthError('Signed in on another device. Please sign in again.', 401);
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    clinicId: dbUser.clinicId,
    clinicSlug: dbUser.clinic?.slug ?? null,
  };
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireSession();
  if (user.role !== 'SUPER_ADMIN') {
    throw new AuthError('Super Admin access required', 403);
  }
  return user;
}

/** Settings (and Analytics, which has no module flag and is doctor-gated
 * in its route) are Doctor login only: stale reception permission rows must
 * never grant them. Patients & scoped counter Billing are allowed for
 * Receptionist (delete/void and revenue summaries remain Doctor-only). */
export function isReceptionDoctorOnlyModule(role: string, moduleKey?: string): boolean {
  return role === 'RECEPTIONIST' && moduleKey === 'SETTINGS';
}

export async function requireTenantSession(
  moduleKey?: ModuleKey,
  action: PermissionAction = 'canRead'
): Promise<{ user: SessionUser; clinicId: string }> {
  const session = await auth();
  const tokenUser = session?.user as unknown as SessionUser | undefined;
  if (!tokenUser?.id) throw new AuthError('Unauthorized', 401);

  // Single-query fetch of user, clinic status, module enablement, and permissions
  const dbUser = await db.user.findUnique({
    where: { id: tokenUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      clinicId: true,
      isActive: true,
      passwordHash: true,
      activeSessionId: true,
      clinic: {
        select: {
          id: true,
          slug: true,
          status: true,
          renewsAt: true,
          graceDays: true,
          ...(moduleKey
            ? {
                modules: {
                  where: { moduleKey },
                  select: { enabled: true },
                  take: 1,
                },
                rolePermissions: {
                  where: { moduleKey },
                  select: {
                    role: true,
                    canRead: true,
                    canCreate: true,
                    canUpdate: true,
                    canDelete: true,
                  },
                },
              }
            : {}),
        },
      },
      ...(moduleKey
        ? {
            userPermissions: {
              where: { moduleKey },
              select: {
                canRead: true,
                canCreate: true,
                canUpdate: true,
                canDelete: true,
              },
              take: 1,
            },
          }
        : {}),
    },
  });

  if (!dbUser || !dbUser.isActive) {
    throw new AuthError('Account is inactive or no longer exists', 401);
  }
  if (!isSessionCurrent(tokenUser.tokenVersion, dbUser.passwordHash)) {
    throw new AuthError('Session revoked. Sign in again.', 401);
  }
  if (!isActiveSessionMatch(tokenUser.sessionId, dbUser.activeSessionId)) {
    throw new AuthError('Signed in on another device. Please sign in again.', 401);
  }
  if (dbUser.role === 'SUPER_ADMIN' || !dbUser.clinicId || !dbUser.clinic) {
    throw new AuthError('Tenant hospital session required', 403);
  }

  const clinic = dbUser.clinic;
  if (isClinicPaused(clinic)) {
    throw new AuthError('Subscription paused or grace period expired', 402);
  }

  if (moduleKey) {
    const mod = clinic.modules?.[0];
    if (!mod || !mod.enabled) {
      throw new AuthError(`Module ${moduleKey} is not enabled for this clinic`, 403);
    }

    if (isReceptionDoctorOnlyModule(dbUser.role, moduleKey)) {
      throw new AuthError('Doctor login required', 403);
    }
    if (dbUser.role !== 'DOCTOR') {
      const userPerm = dbUser.userPermissions?.[0];
      if (userPerm) {
        if (!userPerm[action]) {
          throw new AuthError(`User lacks ${action} on ${moduleKey}`, 403);
        }
      } else {
        const perm = clinic.rolePermissions?.find((rp) => rp.role === dbUser.role);
        if (!perm || !perm[action]) {
          throw new AuthError(`Role ${dbUser.role} lacks ${action} on ${moduleKey}`, 403);
        }
      }
    }
  }

  return {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      clinicId: dbUser.clinicId,
      clinicSlug: clinic.slug,
    },
    clinicId: clinic.id,
  };
}

export async function getEffectivePermissions(clinicId: string, role: UserRole, userId?: string) {
  const [clinic, modules] = await Promise.all([
    db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } }),
    db.clinicModule.findMany({ where: { clinicId } }),
  ]);
  const rolePerms = await db.rolePermission.findMany({ where: { clinicId, role } });
  const rolePermMap = new Map(rolePerms.map((p) => [p.moduleKey, p]));

  const userPerms = userId
    ? await db.userPermission.findMany({ where: { userId } })
    : [];
  const userPermMap = new Map(userPerms.map((p) => [p.moduleKey, p]));

  return modules
    // Billing on Basic stays hidden; reception Billing/Settings flags are
    // forced off below even if stale rows say true (Doctor login only).
    .filter((m) => m.enabled && (hasReportsPlan(clinic?.plan) || m.moduleKey !== 'OPD_BILLING'))
    .map((m) => {
      const p = userPermMap.get(m.moduleKey) ?? rolePermMap.get(m.moduleKey);
      const doctorOnly = isReceptionDoctorOnlyModule(role, m.moduleKey);
      return {
        moduleKey: m.moduleKey,
        canRead: !doctorOnly && (role === 'DOCTOR' ? true : Boolean(p?.canRead)),
        canCreate: !doctorOnly && (role === 'DOCTOR' ? true : Boolean(p?.canCreate)),
        canUpdate: !doctorOnly && (role === 'DOCTOR' ? true : Boolean(p?.canUpdate)),
        canDelete: !doctorOnly && (role === 'DOCTOR' ? true : Boolean(p?.canDelete)),
      };
    });
}

export function isDoctorRole(role:string){return role==='DOCTOR';}
export function requireDoctor(user:SessionUser){if(!isDoctorRole(user.role))throw new AuthError('Doctor login required',403);}
export async function requireReportsPlan(clinicId: string) {
  const clinic = await db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } });
  if (!clinic || !hasReportsPlan(clinic.plan)) {
    throw new AuthError('Reports and billing are available on the Pro plan. Upgrade your plan to view them.', 403);
  }
}
