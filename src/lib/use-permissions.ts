'use client';

import { useQuery } from '@tanstack/react-query';
import { hasReportsPlan, type PermissionAction, type ShiftTimingsMap } from '@/lib/domain';
import { redirectToLoginOn401 } from '@/lib/fetch-json';
import routePermissions from '@/lib/route-permissions.json';

export interface MePermissionsResponse {
  user: {
    id?: string;
    name: string;
    email: string;
    role: string;
    clinicId: string | null;
    clinicSlug: string | null;
  };
  clinic: {
    name: string;
    slug: string;
    plan: string;
    logoUrl?: string;
    brandColor?: string;
    opdBookingOpen?: boolean;
    status?: string;
    renewsAt?: string;
    graceDays?: number;
    shiftTimings?: ShiftTimingsMap;
    timezone?: string;
  } | null;
  permissions: Array<{
    moduleKey: string;
    canRead: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  }>;
}

export function usePermissions() {
  const query = useQuery<MePermissionsResponse>({
    queryKey: ['me-permissions'],
    queryFn: async () => {
      const res = await fetch('/api/permissions/me');
      if (!res.ok) {
        redirectToLoginOn401(res.status);
        throw new Error('Unauthorized');
      }
      return res.json();
    },
    staleTime: 15_000,
    gcTime: 10 * 60_000,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });

  const role = query.data?.user?.role ?? '';
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isClinicAdmin = role === 'DOCTOR'; // Doctor = Clinic owner/admin
  const isDoctor = role === 'DOCTOR';
  const isDoctorRole = role === 'DOCTOR'; // matches server requireDoctor
  const isReceptionist = role === 'RECEPTIONIST';

  const can = (moduleKey: string, action: PermissionAction): boolean => {
    if (isSuperAdmin) return false;
    const perm = query.data?.permissions?.find((p) => p.moduleKey === moduleKey);
    if (!perm) return false;
    if (isClinicAdmin) return true;
    return Boolean(perm[action]);
  };

  const canAccessPage = (href: string): boolean => {
    if (!role) return false;
    const rule = routePermissions.routes.find((r) => href === r.path || href.startsWith(`${r.path}/`));
    if (!rule) return false;
    if (!rule.roles.includes(role)) return false;
    if (isSuperAdmin) return true;
    if (rule.requiresReportsPlan && !hasReportsPlan(query.data?.clinic?.plan)) return false;
    if (rule.moduleKey && !can(rule.moduleKey, 'canRead')) return false;
    return true;
  };

  return {
    ...query,
    role,
    isSuperAdmin,
    isClinicAdmin,
    isDoctor,
    isDoctorRole,
    isReceptionist,
    can,
    canAccessPage,
  };
}
