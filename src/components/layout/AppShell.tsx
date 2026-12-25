'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Command as CommandIcon,
  CreditCard,
  KeyRound,
  Layers,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PauseCircle,
  Power,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { QLogo } from '@/components/ui/q-logo';
import { ClinicMascot } from '@/components/ui/clinic-mascot';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { usePermissions, type MePermissionsResponse } from '@/lib/use-permissions';
import { renewalNotice } from '@/lib/renewal';
import { planLabel } from '@/lib/domain';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { href: '/app/dashboard', label: 'Workspace', moduleKey: null, icon: LayoutGrid },
  { href: '/app/desk', label: 'Queue Desk', moduleKey: 'OPD_QUEUE', icon: Activity },
  { href: '/app/doctor', label: 'Doctor OPD', moduleKey: 'OPD_QUEUE', icon: Stethoscope },
  { href: '/app/patients', label: 'Patients', moduleKey: 'PATIENT_MASTER', icon: Users },
  { href: '/app/billing', label: 'Billing', moduleKey: 'OPD_BILLING', icon: CreditCard },
  { href: '/app/analytics', label: 'Analytics', moduleKey: 'OPD_QUEUE', icon: BarChart3 },
  { href: '/app/plan', label: 'Your Plan', moduleKey: null, icon: Layers },
  { href: '/app/settings', label: 'Settings', moduleKey: 'SETTINGS', icon: Settings },
  { href: '/app/change-password', label: 'Change Password', moduleKey: null, icon: KeyRound },
];

const SUPERADMIN_LINKS = [
  { href: '/superadmin', label: 'Hospitals', icon: Building2, exact: true },
  { href: '/superadmin/action-required', label: 'Action Required', icon: AlertTriangle, exact: false },
  { href: '/superadmin/admins', label: 'Admins', icon: ShieldCheck, exact: false },
];

function roleLabel(role?: string | null) {
  if (role === 'SUPER_ADMIN') return 'Super Admin';
  if (role === 'DOCTOR') return 'Doctor';
  return 'Reception Desk';
}

// Persists sidebar collapsed state across page-level AppShell remounts during
// client navigation so the sidebar never flashes expanded → collapsed.
let lastSidebarCollapsed: boolean | null = null;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const qc = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => lastSidebarCollapsed ?? false);
  const [animateWidth, setAnimateWidth] = useState(false);
  const [opdPromptOpen, setOpdPromptOpen] = useState(false);
  const [closeOpdOpen, setCloseOpdOpen] = useState(false);
  const [expiryPopupOpen, setExpiryPopupOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const { data, isSuperAdmin, isDoctor, can, canAccessPage } = usePermissions();

  const canViewOpdStatus = !isSuperAdmin && can('OPD_QUEUE', 'canRead');
  const canToggleOpd = !isSuperAdmin && can('OPD_QUEUE', 'canUpdate');
  const opdBookingOpen = data?.clinic?.opdBookingOpen ?? true;
  const renewal = !isSuperAdmin && data?.clinic ? renewalNotice(data.clinic) : null;
  const isSuspended = !isSuperAdmin && data?.clinic?.status === 'SUSPENDED';
  const daysRemaining =
    !isSuperAdmin && data?.clinic?.renewsAt
      ? Math.max(0, Math.ceil((new Date(data.clinic.renewsAt).getTime() - Date.now()) / 86_400_000))
      : null;
  const isExpiringWithin3Days =
    !isSuperAdmin && !isSuspended && daysRemaining !== null && daysRemaining <= 3;
  const supportHref = `mailto:hello@tasweekind.com?subject=${encodeURIComponent(
    `Reactivate clinic workspace — ${data?.clinic?.name ?? 'clinic'}`
  )}&body=${encodeURIComponent(
    `Hello QueueForClinic team, please help reactivate our clinic workspace (${data?.clinic?.name ?? ''}).`
  )}`;
  const visibleLinks = NAV_LINKS.filter((l) => canAccessPage(l.href));

  const toggleOpdMutation = useMutation({
    mutationFn: async (nextOpen: boolean) => {
      const res = await fetch('/api/queue', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_OPD_BOOKING', opdBookingOpen: nextOpen }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          typeof body?.error === 'string'
            ? body.error
            : 'Could not update OPD booking status'
        );
      }
      return res.json();
    },
    onSuccess: (_res, nextOpen) => {
      qc.setQueryData<MePermissionsResponse>(['me-permissions'], (old) =>
        old && old.clinic ? { ...old, clinic: { ...old.clinic, opdBookingOpen: nextOpen } } : old
      );
      qc.invalidateQueries({ queryKey: ['me-permissions'] });
      qc.invalidateQueries({ queryKey: ['public-queue'] });
      setOpdPromptOpen(false);
      setCloseOpdOpen(false);
      toast.success(nextOpen ? 'OPD Booking is now LIVE for patients' : 'OPD Booking paused');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not update OPD booking status'),
  });

  useEffect(() => {
    if (canToggleOpd && data?.clinic && data.clinic.opdBookingOpen === false) {
      try {
        const dismissed = sessionStorage.getItem('qf_opd_prompt_dismissed');
        if (!dismissed) setOpdPromptOpen(true);
      } catch {
        setOpdPromptOpen(true);
      }
    }
  }, [canToggleOpd, data?.clinic]);

  useEffect(() => {
    if (!isExpiringWithin3Days) {
      setExpiryPopupOpen(false);
      return;
    }
    try {
      const key = `qf_expiry_popup_${data?.clinic?.slug ?? 'clinic'}_${daysRemaining}`;
      if (!sessionStorage.getItem(key)) setExpiryPopupOpen(true);
    } catch {
      setExpiryPopupOpen(true);
    }
  }, [isExpiringWithin3Days, data?.clinic?.slug, daysRemaining]);

  const dismissExpiryPopup = () => {
    try {
      const key = `qf_expiry_popup_${data?.clinic?.slug ?? 'clinic'}_${daysRemaining}`;
      sessionStorage.setItem(key, '1');
    } catch {
      // ignore
    }
    setExpiryPopupOpen(false);
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('qf_sidebar_collapsed') === '1';
      lastSidebarCollapsed = saved;
      setCollapsed((prev) => (prev === saved ? prev : saved));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = () => {
      if (mq.matches) setMobileOpen(false);
    };
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const toggleCollapse = () => {
    setAnimateWidth(true);
    setCollapsed((prev) => {
      const next = !prev;
      lastSidebarCollapsed = next;
      try {
        localStorage.setItem('qf_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpdToggleRequest = (nextOpen: boolean) => {
    if (!canToggleOpd || toggleOpdMutation.isPending) return;
    if (!nextOpen) {
      setCloseOpdOpen(true);
    } else {
      toggleOpdMutation.mutate(true);
    }
  };

  const brandName = isSuperAdmin ? 'QueueForClinic' : data?.clinic?.name ?? 'QueueForClinic';
  const brandHref = isSuperAdmin ? '/superadmin' : '/app/dashboard';

  // Use redirect:false so localhost stays on localhost instead of bouncing to
  // AUTH_URL (production). Clearing the query cache prevents stale data flashing.
  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut({ redirect: false });
      qc.clear();
      window.location.replace('/login');
    } catch {
      setSigningOut(false);
      toast.error('Could not sign out. Please try again.');
    }
  };

  return (
    <div className="flex min-h-dvh bg-[#f4f2f0] text-[#0c0a08]">
      <CommandPalette />

      {/* Desktop Left Sidebar */}
      <aside
        className={cn(
          'sticky top-0 z-40 hidden h-dvh shrink-0 flex-col border-r border-[#e5e7eb] bg-white md:flex',
          animateWidth && 'transition-[width] duration-200 ease-out',
          collapsed ? 'w-[68px]' : 'w-[244px]'
        )}
      >
        {/* Brand Header — clicking QLogo expands when collapsed (no extra icon) */}
        <div
          className={cn(
            'border-b border-[#e5e7eb]',
            collapsed
              ? 'flex h-16 items-center justify-center px-2'
              : 'flex h-16 items-center justify-between gap-2 px-4'
          )}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-10 w-10 items-center justify-center rounded-[8px] transition-colors hover:bg-[#f4f2f0] cursor-pointer"
            >
              <QLogo className="h-7 w-7 shrink-0" />
            </button>
          ) : (
            <>
              <Link
                href={brandHref}
                title={brandName}
                className="flex min-w-0 items-center gap-2.5 text-[14px] font-normal tracking-[-0.01em] text-[#0c0a08]"
              >
                <QLogo className="h-7 w-7 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate leading-tight">{brandName}</span>
                  {isSuperAdmin ? (
                    <span className="block text-[11px] font-normal text-[#6d6c6b] leading-tight">
                      Super Admin
                    </span>
                  ) : (
                    data?.clinic?.plan && (
                      <span className="block text-[11px] font-normal text-[#6d6c6b] leading-tight">
                        {planLabel(data.clinic.plan)} plan
                      </span>
                    )
                  )}
                </span>
              </Link>
              <button
                type="button"
                onClick={toggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[#6d6c6b] transition-colors hover:bg-[#f4f2f0] hover:text-[#0c0a08] cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </>
          )}
        </div>

        {/* Quick Command Search */}
        {!collapsed && (
          <div className="px-3 pt-3">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
              className="group flex h-9 w-full items-center justify-between rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] px-3 text-[13px] text-[#6d6c6b] transition-colors hover:border-[#0c0a08]/40 hover:text-[#0c0a08] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <AnimatedIcon icon={CommandIcon} className="h-3.5 w-3.5" motion="none" />
                <span>Quick jump</span>
              </span>
              <kbd className="rounded-[4px] border border-[#e5e7eb] bg-white px-1.5 py-0.5 font-mono text-[10px] font-normal text-[#6d6c6b]">
                ⌘K
              </kbd>
            </button>
          </div>
        )}

        {/* Sidebar Navigation Links — Ramp editorial monochrome + #e4f222 active state + floating tooltips */}
        <nav
          className={cn(
            'flex-1 space-y-1 px-3 py-4',
            collapsed ? 'overflow-visible' : 'overflow-y-auto'
          )}
          aria-label="Sidebar Navigation"
        >
          {isSuperAdmin
            ? SUPERADMIN_LINKS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    className={cn(
                      'group relative flex h-9 items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-normal transition-colors',
                      active
                        ? 'bg-[#e4f222] text-[#0c0a08]'
                        : 'text-[#6d6c6b] hover:bg-[#f4f2f0] hover:text-[#0c0a08]',
                      collapsed && 'justify-center px-0'
                    )}
                  >
                    <AnimatedIcon
                      icon={item.icon}
                      className={cn('h-4 w-4', active ? 'text-[#0c0a08]' : 'text-[#6d6c6b] group-hover:text-[#0c0a08]')}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {collapsed && (
                      <span
                        role="tooltip"
                        className="pointer-events-none invisible absolute left-[calc(100%+12px)] top-1/2 z-[60] -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-[6px] bg-[#1a1919] px-2.5 py-1.5 text-[12px] font-normal text-white opacity-0 shadow-[0_8px_20px_-6px_rgba(12,10,8,0.35)] transition-[opacity,transform,visibility] duration-150 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-[#1a1919]"
                        />
                        {item.label}
                      </span>
                    )}
                  </Link>
                );
              })
            : visibleLinks.map((l) => {
                const active = pathname.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-label={l.label}
                    className={cn(
                      'group relative flex h-9 items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-normal transition-colors',
                      active
                        ? 'bg-[#e4f222] text-[#0c0a08]'
                        : 'text-[#6d6c6b] hover:bg-[#f4f2f0] hover:text-[#0c0a08]',
                      collapsed && 'justify-center px-0'
                    )}
                  >
                    <AnimatedIcon
                      icon={l.icon}
                      className={cn('h-4 w-4', active ? 'text-[#0c0a08]' : 'text-[#6d6c6b] group-hover:text-[#0c0a08]')}
                    />
                    {!collapsed && <span className="truncate">{l.label}</span>}
                    {collapsed && (
                      <span
                        role="tooltip"
                        className="pointer-events-none invisible absolute left-[calc(100%+12px)] top-1/2 z-[60] -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-[6px] bg-[#1a1919] px-2.5 py-1.5 text-[12px] font-normal text-white opacity-0 shadow-[0_8px_20px_-6px_rgba(12,10,8,0.35)] transition-[opacity,transform,visibility] duration-150 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-[#1a1919]"
                        />
                        {l.label}
                      </span>
                    )}
                  </Link>
                );
              })}
        </nav>

        {/* Sidebar Footer: OPD Toggle, User & Sign Out */}
        <div className="space-y-2.5 border-t border-[#e5e7eb] p-3">
          {canViewOpdStatus && (
            <div
              className={cn(
                'flex items-center justify-between gap-2.5 rounded-[10px] border border-[#e5e7eb] bg-white px-3 py-2.5',
                collapsed && 'justify-center px-0'
              )}
              title={`OPD booking: ${opdBookingOpen ? 'Open' : 'Paused'}`}
            >
              {collapsed ? (
                <button
                  type="button"
                  disabled={!canToggleOpd || toggleOpdMutation.isPending}
                  aria-label={opdBookingOpen ? 'OPD Booking Open — click to pause' : 'OPD Booking Paused — click to open'}
                  onClick={() => handleOpdToggleRequest(!opdBookingOpen)}
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f4f2f0] disabled:cursor-default cursor-pointer"
                >
                  <span
                    className={cn(
                      'h-2.5 w-2.5 rounded-full',
                      opdBookingOpen ? 'bg-[#15803d]' : 'bg-[#6d6c6b]'
                    )}
                  />
                </button>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] font-normal text-[#0c0a08]">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          opdBookingOpen ? 'bg-[#15803d]' : 'bg-[#6d6c6b]'
                        )}
                      />
                      <span className="truncate">OPD booking</span>
                    </div>
                    <p className="mt-0.5 pl-3.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      {opdBookingOpen ? 'Open' : 'Paused'}
                    </p>
                  </div>
                  {canToggleOpd ? (
                    <Switch
                      aria-label="Toggle OPD Booking"
                      checked={opdBookingOpen}
                      disabled={toggleOpdMutation.isPending}
                      onCheckedChange={handleOpdToggleRequest}
                    />
                  ) : null}
                </>
              )}
            </div>
          )}

          {!collapsed && data?.user && (
            <div className="rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] px-3 py-2.5">
              <div className="truncate text-[13px] font-normal text-[#0c0a08]">
                {data.user.name}
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge variant="neutral" className="text-[10px]">
                  {roleLabel(data.user.role)}
                </Badge>
                {!isSuperAdmin && data.clinic && (
                  <Badge variant="dark" className="text-[10px]">
                    {planLabel(data.clinic.plan)}
                  </Badge>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            aria-label="Sign out"
            className={cn(
              'group relative flex h-9 w-full items-center gap-2.5 rounded-[6px] border border-[#e5e7eb] bg-white px-3 text-[13px] font-normal text-[#0c0a08] transition-colors hover:bg-[#f4f2f0] cursor-pointer',
              collapsed && 'justify-center px-0'
            )}
          >
            <AnimatedIcon icon={LogOut} className="h-4 w-4 text-[#6d6c6b] group-hover:text-[#0c0a08]" />
            {!collapsed && <span>Sign out</span>}
            {collapsed && (
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-[6px] bg-[#1a1919] px-2.5 py-1.5 text-[12px] font-normal text-white opacity-0 shadow-[0_8px_20px_-6px_rgba(12,10,8,0.35)] transition-[opacity,transform,visibility] duration-150 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-[#1a1919]"
                />
                Sign out
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar only (never duplicated on desktop for any role) */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[#e5e7eb] bg-white px-4 md:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              variant="subtle"
              size="icon"
              className="h-11 w-11 shrink-0 rounded-[6px]"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-4 w-4" strokeWidth={1.6} />
            </Button>
            <Link
              href={brandHref}
              className="flex min-w-0 items-center gap-2 text-[14px] font-normal tracking-[-0.01em] text-[#0c0a08]"
            >
              <QLogo className="h-6 w-6 shrink-0" />
              <span className="truncate">{brandName}</span>
            </Link>
          </div>
          <Button
            variant="subtle"
            size="sm"
            className="shrink-0"
            onClick={() => setLogoutOpen(true)}
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Sign out</span>
          </Button>
        </header>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-[min(84vw,288px)] max-w-none">
            <SheetHeader>
              <SheetTitle className="flex min-w-0 items-center gap-2 pr-8">
                <QLogo className="h-6 w-6 shrink-0" />
                <span className="min-w-0 truncate">{brandName}</span>
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-1 flex-col gap-1" aria-label="Mobile Navigation">
              {isSuperAdmin
                ? SUPERADMIN_LINKS.map((item) => {
                    const active = item.exact
                      ? pathname === item.href
                      : pathname.startsWith(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex min-h-[44px] items-center gap-3 rounded-[6px] px-3.5 text-[14px] font-normal transition-colors',
                          active
                            ? 'bg-[#e4f222] text-[#0c0a08]'
                            : 'text-[#6d6c6b] hover:bg-[#f4f2f0] hover:text-[#0c0a08]'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                        {item.label}
                      </Link>
                    );
                  })
                : visibleLinks.map((l) => {
                    const active = pathname.startsWith(l.href);
                    const Icon = l.icon;
                    return (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex min-h-[44px] items-center gap-3 rounded-[6px] px-3.5 text-[14px] font-normal transition-colors',
                          active
                            ? 'bg-[#e4f222] text-[#0c0a08]'
                            : 'text-[#6d6c6b] hover:bg-[#f4f2f0] hover:text-[#0c0a08]'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                        {l.label}
                      </Link>
                    );
                  })}
            </nav>

            <div className="mt-4 space-y-2.5 border-t border-[#e5e7eb] pt-4">
              {canViewOpdStatus && (
                <div className="flex items-center justify-between gap-2.5 rounded-[10px] border border-[#e5e7eb] bg-[#f4f2f0] px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] text-[#0c0a08]">
                      <span
                        aria-hidden="true"
                        className={cn('h-2 w-2 shrink-0 rounded-full', opdBookingOpen ? 'bg-[#15803d]' : 'bg-[#6d6c6b]')}
                      />
                      <span>OPD booking</span>
                    </div>
                    <p className="mt-0.5 pl-3.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      {opdBookingOpen ? 'Open' : 'Paused'}
                    </p>
                  </div>
                  {canToggleOpd && (
                    <Switch
                      aria-label="Toggle OPD Booking"
                      checked={opdBookingOpen}
                      disabled={toggleOpdMutation.isPending}
                      onCheckedChange={handleOpdToggleRequest}
                    />
                  )}
                </div>
              )}

              {data?.user && (
                <div className="rounded-[10px] border border-[#e5e7eb] bg-[#f4f2f0] px-3 py-2">
                  <div className="truncate text-[13px] text-[#0c0a08]">{data.user.name}</div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge variant="neutral" className="text-[10px]">{roleLabel(data.user.role)}</Badge>
                    {!isSuperAdmin && data.clinic && (
                      <Badge variant="dark" className="text-[10px]">{planLabel(data.clinic.plan)}</Badge>
                    )}
                  </div>
                </div>
              )}

              <Button
                variant="subtle"
                className="min-h-[44px] w-full justify-start"
                onClick={() => setLogoutOpen(true)}
              >
                <LogOut className="h-4 w-4" strokeWidth={1.6} />
                Sign out
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-8">
          {renewal && (
            <div
              role="alert"
              className={
                renewal.state === 'expired'
                  ? 'mb-6 rounded-[12px] border border-[#f26052]/30 bg-[#f26052]/8 px-4 py-3 text-[13px] font-medium text-[#b93225]'
                  : 'mb-6 rounded-[12px] border border-[#ffa64d]/40 bg-[#ffa64d]/10 px-4 py-3 text-[13px] font-medium text-[#9a5206]'
              }
            >
              {renewal.message}
            </div>
          )}
          {isSuspended ? (
            <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center text-center">
              <div className="w-full rounded-[16px] border border-[#e5e7eb] bg-white p-7 space-y-5">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08]">
                  <PauseCircle className="h-6 w-6" strokeWidth={1.5} />
                </span>
                <div className="space-y-2">
                  <h1 className="text-[22px] font-normal leading-tight tracking-[-0.015em] text-[#0c0a08]">
                    Workspace temporarily paused
                  </h1>
                  <p className="text-[14px] leading-relaxed text-[#6d6c6b]">
                    Access for <span className="text-[#0c0a08]">{data?.clinic?.name}</span> has been temporarily paused. All
                    your patient records, queue history, and invoices are safely preserved.
                  </p>
                  <p className="text-[13px] leading-relaxed text-[#6d6c6b]">
                    Please contact your Super Admin to restore access.
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <a
                    href={supportHref}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-[6px] bg-[#e4f222] px-4 text-[13px] font-normal text-[#0c0a08] transition-colors hover:bg-[#d8e61e]"
                  >
                    Contact Support
                  </a>
                  <Button
                    type="button"
                    variant="subtle"
                    className="min-h-[42px] flex-1"
                    onClick={() => setLogoutOpen(true)}
                  >
                    Sign out
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar — Fitts's Law & Jakob's Law (thumb zone, max 4–5 items) */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5e7eb] bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
          {isSuperAdmin ? (
            <>
              {SUPERADMIN_LINKS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex min-h-[48px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-3 text-[11px] font-normal transition-colors',
                      active ? 'bg-[#e4f222] text-[#0c0a08]' : 'text-[#6d6c6b]'
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.6} />
                    <span>{item.label === 'Action Required' ? 'Alerts' : item.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex min-h-[48px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-3 text-[11px] font-normal text-[#6d6c6b] cursor-pointer"
              >
                <Menu className="h-5 w-5" strokeWidth={1.6} />
                <span>More</span>
              </button>
            </>
          ) : (
            <>
              {visibleLinks.slice(0, 4).map((l) => {
                const active = pathname.startsWith(l.href);
                const Icon = l.icon;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={cn(
                      'flex min-h-[48px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-2 text-[11px] font-normal transition-colors',
                      active ? 'bg-[#e4f222] text-[#0c0a08]' : 'text-[#6d6c6b]'
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.6} />
                    <span className="truncate">{l.label === 'Queue Desk' ? 'Desk' : l.label === 'Doctor OPD' ? 'Doctor' : l.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex min-h-[48px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[6px] px-2 text-[11px] font-normal text-[#6d6c6b] cursor-pointer"
              >
                <Menu className="h-5 w-5" strokeWidth={1.6} />
                <span>More</span>
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Start OPD Booking Alert Dialog on Sign-In when paused */}
      <Dialog
        open={opdPromptOpen}
        onOpenChange={(open) => {
          setOpdPromptOpen(open);
          if (!open) {
            try {
              sessionStorage.setItem('qf_opd_prompt_dismissed', '1');
            } catch {
              // ignore
            }
          }
        }}
      >
        <DialogContent className="max-w-sm text-center">
          <DialogHeader className="items-center text-center pr-0">
            <ClinicMascot mood="wave" size="sm" className="mb-1" />
            <DialogTitle>Start OPD booking?</DialogTitle>
            <DialogDescription>
              Patient self-booking is disabled. Reception issues tokens for{' '}
              <strong>{data?.clinic?.name}</strong>. Enable it now, or toggle it anytime from the sidebar.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              variant="subtle"
              onClick={() => {
                setOpdPromptOpen(false);
                try {
                  sessionStorage.setItem('qf_opd_prompt_dismissed', '1');
                } catch {
                  // ignore
                }
              }}
            >
              Keep paused
            </Button>
            <Button
              type="button"
              disabled={toggleOpdMutation.isPending}
              onClick={() => toggleOpdMutation.mutate(true)}
            >
              <Power className="h-4 w-4" strokeWidth={1.6} />
              {toggleOpdMutation.isPending ? 'Starting…' : 'Start OPD now'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Service Ending Soon Popup (≤ 3 days remaining) */}
      <Dialog open={expiryPopupOpen} onOpenChange={(open) => !open && dismissExpiryPopup()}>
        <DialogContent className="max-w-sm p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[18px] font-normal text-[#0c0a08]">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#d97706]" strokeWidth={1.6} />
              <span>
                {daysRemaining === 0
                  ? 'Service ends today'
                  : daysRemaining === 1
                  ? 'Service ends in 1 day'
                  : `Service ends in ${daysRemaining} days`}
              </span>
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[#6d6c6b]">
              Your subscription for <span className="text-[#0c0a08]">{data?.clinic?.name}</span> is ending soon
              {data?.clinic?.renewsAt
                ? ` (${new Date(data.clinic.renewsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })})`
                : ''}
              . Please contact your Super Admin to renew and avoid any interruption.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex items-center justify-end gap-2">
            <a
              href={supportHref}
              className="inline-flex min-h-[36px] items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-white px-3 text-[13px] font-normal text-[#0c0a08] hover:bg-[#f4f2f0]"
            >
              Contact Super Admin
            </a>
            <Button
              type="button"
              size="sm"
              className="bg-[#e4f222] text-[#0c0a08] hover:bg-[#d8e61e]"
              onClick={dismissExpiryPopup}
            >
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Minimal Close OPD Booking Confirmation Dialog */}
      <Dialog open={closeOpdOpen} onOpenChange={(open) => !toggleOpdMutation.isPending && setCloseOpdOpen(open)}>
        <DialogContent className="max-w-sm p-5">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-normal text-[#0c0a08]">Close OPD booking?</DialogTitle>
            <DialogDescription className="text-[13px] text-[#6d6c6b]">
              New self-bookings will be paused. You can still add walk-in patients at the desk.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="subtle"
              size="sm"
              disabled={toggleOpdMutation.isPending}
              onClick={() => setCloseOpdOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={toggleOpdMutation.isPending}
              onClick={() => toggleOpdMutation.mutate(false)}
              className="bg-[#0c0a08] text-white hover:bg-[#1a1919]"
            >
              {toggleOpdMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {toggleOpdMutation.isPending ? 'Closing…' : 'Close booking'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Minimal Sign-Out Confirmation Dialog (all roles) */}
      <Dialog open={logoutOpen} onOpenChange={(open) => !signingOut && setLogoutOpen(open)}>
        <DialogContent className="max-w-sm p-5">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-normal text-[#0c0a08]">Sign out?</DialogTitle>
            <DialogDescription className="text-[13px] text-[#6d6c6b]">
              Do you want to sign out of {brandName}?
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="subtle"
              size="sm"
              disabled={signingOut}
              onClick={() => setLogoutOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={signingOut}
              onClick={handleSignOut}
              className="bg-[#e4f222] text-[#0c0a08] hover:bg-[#d8e61e]"
            >
              {signingOut && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
