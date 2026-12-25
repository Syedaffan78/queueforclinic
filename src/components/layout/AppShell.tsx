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
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  Settings,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { AnimatedIcon, AnimatedIconSwap } from '@/components/ui/animated-icon';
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
  { href: '/app/plan', label: 'Your Plan', moduleKey: null, icon: Sparkles },
  { href: '/app/settings', label: 'Settings', moduleKey: 'SETTINGS', icon: Settings },
  { href: '/app/change-password', label: 'Change Password', moduleKey: null, icon: KeyRound },
];

const SUPERADMIN_LINKS = [
  { href: '/superadmin', label: 'Hospitals', icon: Building2, exact: true },
  { href: '/superadmin/action-required', label: 'Action Required', icon: AlertTriangle, exact: false },
];

function roleLabel(role?: string | null) {
  if (role === 'SUPER_ADMIN') return 'Super Admin';
  if (role === 'DOCTOR') return 'Doctor';
  return 'Reception Desk';
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const qc = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [opdPromptOpen, setOpdPromptOpen] = useState(false);

  const { data, isSuperAdmin, isDoctor, can, canAccessPage } = usePermissions();

  const canViewOpdStatus = !isSuperAdmin && can('OPD_QUEUE', 'canRead');
  const canToggleOpd = !isSuperAdmin && !isDoctor && can('OPD_QUEUE', 'canUpdate');
  const opdBookingOpen = data?.clinic?.opdBookingOpen ?? true;
  const renewal = !isSuperAdmin && data?.clinic ? renewalNotice(data.clinic) : null;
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
    try {
      const saved = localStorage.getItem('qf_sidebar_collapsed');
      if (saved === '1') setCollapsed(true);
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
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('qf_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const brandName = isSuperAdmin ? 'QueueForClinic' : data?.clinic?.name ?? 'QueueForClinic';
  const brandHref = isSuperAdmin ? '/superadmin' : '/app/dashboard';

  return (
    <div className="flex min-h-dvh bg-[#f4f2f0] text-[#0c0a08]">
      <CommandPalette />

      {/* Desktop Left Sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[#e5e7eb] bg-white transition-[width] duration-200 ease-out md:flex',
          collapsed ? 'w-[68px]' : 'w-[244px]'
        )}
      >
        {/* Brand Header — vertical stack when collapsed so logo & toggle never collide */}
        <div
          className={cn(
            'border-b border-[#e5e7eb]',
            collapsed
              ? 'flex flex-col items-center gap-2 px-2 py-3'
              : 'flex h-16 items-center justify-between gap-2 px-4'
          )}
        >
          <Link
            href={brandHref}
            title={brandName}
            className={cn(
              'flex min-w-0 items-center gap-2.5 text-[14px] font-normal tracking-[-0.01em] text-[#0c0a08]',
              collapsed && 'justify-center'
            )}
          >
            <QLogo className="h-7 w-7 shrink-0" />
            {!collapsed && (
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
            )}
          </Link>
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[#6d6c6b] transition-colors hover:bg-[#f4f2f0] hover:text-[#0c0a08] cursor-pointer"
          >
            <AnimatedIconSwap
              active={collapsed}
              iconA={PanelLeftClose}
              iconB={PanelLeftOpen}
              className="h-4 w-4"
            />
          </button>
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

        {/* Sidebar Navigation Links — Ramp editorial monochrome + #e4f222 active state */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Sidebar Navigation">
          {isSuperAdmin
            ? SUPERADMIN_LINKS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={cn(
                      'group flex h-9 items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-normal transition-colors',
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
                  </Link>
                );
              })
            : visibleLinks.map((l) => {
                const active = pathname.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    title={l.label}
                    className={cn(
                      'group flex h-9 items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-normal transition-colors',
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
                  </Link>
                );
              })}
        </nav>

        {/* Sidebar Footer: OPD Toggle, User & Sign Out */}
        <div className="space-y-2.5 border-t border-[#e5e7eb] p-3">
          {canViewOpdStatus && (
            <div
              className={cn(
                'flex items-center justify-between rounded-[12px] border px-3 py-2 transition-colors',
                opdBookingOpen
                  ? 'border-[#16ca2e]/25 bg-[#16ca2e]/5'
                  : 'border-[#ffa64d]/35 bg-[#ffa64d]/10',
                collapsed && 'justify-center px-1.5'
              )}
              title={
                canToggleOpd
                  ? opdBookingOpen
                    ? 'OPD Booking is Open'
                    : 'OPD Booking is Paused'
                  : `OPD Booking is ${opdBookingOpen ? 'Open' : 'Paused'}`
              }
            >
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-[12px] font-normal text-[#0c0a08]">OPD booking</div>
                  <div
                    className={cn(
                      'text-[11px] font-medium',
                      opdBookingOpen ? 'text-[#127a21]' : 'text-[#9a5206]'
                    )}
                  >
                    {opdBookingOpen ? 'Live & accepting' : 'Paused'}
                  </div>
                </div>
              )}
              {canToggleOpd ? (
                <Switch
                  aria-label="Toggle OPD Booking"
                  checked={opdBookingOpen}
                  disabled={toggleOpdMutation.isPending}
                  onCheckedChange={(checked) => toggleOpdMutation.mutate(checked)}
                />
              ) : (
                <span
                  aria-label={opdBookingOpen ? 'OPD Booking Live' : 'OPD Booking Paused'}
                  className={cn(
                    'h-2.5 w-2.5 shrink-0 rounded-full',
                    opdBookingOpen ? 'bg-[#16ca2e]' : 'bg-[#ffa64d]'
                  )}
                />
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
            onClick={() => signOut({ callbackUrl: '/login' })}
            title="Sign out"
            className={cn(
              'group flex h-9 w-full items-center gap-2.5 rounded-[6px] border border-[#e5e7eb] bg-white px-3 text-[13px] font-normal text-[#0c0a08] transition-colors hover:bg-[#f4f2f0] cursor-pointer',
              collapsed && 'justify-center px-0'
            )}
          >
            <AnimatedIcon icon={LogOut} className="h-4 w-4 text-[#6d6c6b] group-hover:text-[#0c0a08]" />
            {!collapsed && <span>Sign out</span>}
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
            onClick={() => signOut({ callbackUrl: '/login' })}
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>Sign out</span>
          </Button>
        </header>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent className="max-w-xs">
            <SheetHeader>
              <SheetTitle className="flex min-w-0 items-center gap-2 pr-8">
                <QLogo className="h-6 w-6 shrink-0" />
                <span className="min-w-0 truncate">{brandName}</span>
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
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
              <Button
                variant="subtle"
                className="mt-4 min-h-[44px] justify-start"
                onClick={() => signOut({ callbackUrl: '/login' })}
              >
                <LogOut className="h-4 w-4" strokeWidth={1.6} />
                Sign out
              </Button>
            </nav>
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
          {children}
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
    </div>
  );
}
