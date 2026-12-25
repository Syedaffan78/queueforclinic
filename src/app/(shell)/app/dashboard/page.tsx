'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Clock,
  CreditCard,
  Settings,
  Stethoscope,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { MODULE_CATALOG } from '@/lib/domain';
import { usePermissions } from '@/lib/use-permissions';
import { useQueueStream } from '@/lib/use-queue-stream';

interface DashboardResponse {
  user: { name: string; role: string };
  clinic: { name: string; slug: string; plan: string };
  dateKey: string;
  metrics: Array<{ label: string; value: string | number; href: string | null; sublabel?: string }>;
  permissions: Array<{ moduleKey: string; canRead: boolean }>;
  recentLogs: Array<{ id: string; action: string; entityType: string; createdAt: string }>;
}

const MODULE_ICONS: Record<string, typeof Activity> = {
  OPD_QUEUE: Activity,
  PATIENT_MASTER: Users,
  OPD_BILLING: CreditCard,
  ANALYTICS: BarChart3,
  SETTINGS: Settings,
};

function formatActionLabel(action: string) {
  return action
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatEntityBadge(entityType: string) {
  const cleaned = entityType.replaceAll('_', ' ').toUpperCase();
  if (cleaned.includes('TOKEN') || cleaned.includes('QUEUE')) return 'QUEUE';
  if (cleaned.includes('PATIENT')) return 'PATIENT';
  if (cleaned.includes('INVOICE') || cleaned.includes('BILL')) return 'BILLING';
  if (cleaned.includes('CLINIC') || cleaned.includes('SETTING') || cleaned.includes('DOCTOR')) return 'CLINIC';
  return cleaned.slice(0, 12);
}

function entityIcon(entityType: string) {
  const tag = formatEntityBadge(entityType);
  if (tag === 'BILLING') return CreditCard;
  if (tag === 'PATIENT') return Users;
  if (tag === 'QUEUE') return Activity;
  return Settings;
}

function formatActivityTime(iso: string) {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins >= 0 && mins < 1) return 'Just now';
  if (mins >= 1 && mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hrs < 6 ? `${hrs}h ago` : `Today · ${timeStr}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${timeStr}`;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${timeStr}`;
}

function groupConsecutiveLogs(logs: DashboardResponse['recentLogs']) {
  const grouped: Array<DashboardResponse['recentLogs'][number] & { count: number }> = [];
  for (const log of logs) {
    const prev = grouped[grouped.length - 1];
    if (prev && prev.action === log.action && prev.entityType === log.entityType) {
      prev.count += 1;
    } else {
      grouped.push({ ...log, count: 1 });
    }
  }
  return grouped;
}

export default function RoleDashboardPage() {
  useQueueStream({ queryKey: ['role-dashboard'] });

  const { data, isLoading, isError, error, refetch } = useQuery<DashboardResponse>({
    queryKey: ['role-dashboard'],
    queryFn: async () => {
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error('Failed to load workspace');
      return res.json();
    },
    refetchInterval: 4000,
  });

  const { isDoctor, canAccessPage } = usePermissions();

  const shortcuts = MODULE_CATALOG.filter((m) => m.v1Implemented)
    .map((m) => {
      if (m.key === 'OPD_QUEUE' && isDoctor) {
        return {
          ...m,
          label: 'Doctor OPD Console',
          description: 'Live consultation queue, status toggle, and next-patient calling.',
          href: '/app/doctor',
          icon: Stethoscope,
        };
      }
      return {
        ...m,
        icon: MODULE_ICONS[m.key] ?? Activity,
      };
    })
    .filter((m) => canAccessPage(m.href));

  return (
    <AppShell>
      <div className="space-y-8 py-2">
        {/* Header */}
        {isError && (
          <Card surface="white" className="flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/60">
            <p className="text-[13px] text-red-700">
              {error instanceof Error ? error.message : 'Unable to load workspace.'}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-[6px] border border-red-200 bg-white px-3 py-1.5 text-[13px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
            >
              Retry
            </button>
          </Card>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e7eb] pb-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b] tabular-nums">
              {data?.clinic.name ?? 'Workspace'} {data?.dateKey ? `· ${data.dateKey}` : ''}
            </p>
            <h1 className="mt-1 text-[36px] font-normal leading-[1.08] tracking-[-0.02em] text-[#0c0a08]">
              {data ? `Welcome, ${data.user.name.split(' ')[0]}.` : 'Workspace'}
            </h1>
          </div>
          {data?.user.role && (
            <Badge variant="dark" className="px-3 py-1">
              {data.user.role.replaceAll('_', ' ')}
            </Badge>
          )}
        </div>

        {/* KPI Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-[16px]" />)
            : (data?.metrics ?? []).map((m, idx) => {
                const isRestricted = !m.href;
                const cardBody = (
                  <Card
                    surface="white"
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className={`animate-reveal-mask flex h-full flex-col justify-between transition-colors ${
                      isRestricted
                        ? 'border-[#e5e7eb] bg-[#faf9f8]'
                        : idx === 0
                          ? 'border-[#0c0a08] hover:border-[#0c0a08]/40'
                          : 'border-[#e5e7eb] hover:border-[#0c0a08]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                        {m.label}
                      </span>
                      {!isRestricted && (
                        <AnimatedIcon
                          icon={ArrowRight}
                          motion="hover-nudge"
                          className="h-3.5 w-3.5 text-[#6d6c6b] group-hover:text-[#0c0a08]"
                        />
                      )}
                    </div>
                    <div className="mt-4">
                      <span
                        className={
                          isRestricted
                            ? 'text-[18px] font-normal leading-snug text-[#6d6c6b]'
                            : 'text-[36px] font-normal leading-none tracking-[-0.02em] text-[#0c0a08] tabular-nums'
                        }
                      >
                        {m.value}
                      </span>
                      {m.sublabel && (
                        <p className="mt-2 text-[12px] text-[#6d6c6b] tabular-nums">{m.sublabel}</p>
                      )}
                    </div>
                  </Card>
                );
                return m.href ? (
                  <Link key={m.label} href={m.href} className="group block">
                    {cardBody}
                  </Link>
                ) : (
                  <div key={m.label} className="block">
                    {cardBody}
                  </div>
                );
              })}
        </div>

        {/* Role-Permitted Modules */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              Your Modules
            </h2>
            <span className="font-mono text-[10px] text-[#6d6c6b] tabular-nums">
              {shortcuts.length} available
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shortcuts.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link key={mod.key} href={mod.href} className="group block">
                  <Card
                    surface="white"
                    className="flex h-full items-start gap-3.5 p-4 transition-colors hover:border-[#0c0a08]/40"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08] transition-colors group-hover:border-[#e4f222] group-hover:bg-[#e4f222]">
                      <Icon className="h-4 w-4" strokeWidth={1.6} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-[15px] font-normal text-[#0c0a08]">{mod.label}</h3>
                        <AnimatedIcon
                          icon={ArrowRight}
                          motion="hover-nudge"
                          className="h-3.5 w-3.5 shrink-0 text-[#6d6c6b] group-hover:text-[#0c0a08]"
                        />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-[1.4] text-[#6d6c6b]">
                        {mod.description}
                      </p>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <Card surface="white" className="p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-4">
            <div>
              <h2 className="text-[16px] font-normal text-[#0c0a08]">Recent Activity</h2>
              <p className="text-[12px] text-[#6d6c6b]">
                {isDoctor ? 'Latest queue, patient, and billing events.' : 'Latest queue events for today.'}
              </p>
            </div>
            {data && data.recentLogs.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b] tabular-nums">
                <Clock className="h-3 w-3" strokeWidth={1.6} />
                {data.recentLogs.length} events
              </span>
            )}
          </div>

          {isLoading && !data ? (
            <div className="divide-y divide-[#e5e7eb]" role="status" aria-label="Loading recent activity">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Skeleton className="h-9 w-9 shrink-0 rounded-[10px]" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-40 rounded-[6px]" />
                      <Skeleton className="h-3 w-20 rounded-[6px]" />
                    </div>
                  </div>
                  <Skeleton className="h-3 w-14 rounded-[6px]" />
                </div>
              ))}
            </div>
          ) : data && data.recentLogs.length > 0 ? (
            <ul className="divide-y divide-[#e5e7eb]" aria-label="Recent activity">
              {groupConsecutiveLogs(data.recentLogs).map((log, idx) => {
                const Icon = entityIcon(log.entityType);
                const isLatest = idx === 0;
                return (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#f4f2f0]/60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border ${
                          isLatest
                            ? 'border-[#e4f222] bg-[#e4f222] text-[#0c0a08]'
                            : 'border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08]'
                        }`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.6} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-[14px] font-normal text-[#0c0a08]">
                            {formatActionLabel(log.action)}
                          </p>
                          {log.count > 1 && (
                            <span className="shrink-0 rounded-[4px] border border-[#e5e7eb] bg-[#f4f2f0] px-1.5 py-0.5 font-mono text-[10px] text-[#6d6c6b] tabular-nums">
                              ×{log.count}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#6d6c6b]">
                          {formatEntityBadge(log.entityType).charAt(0) +
                            formatEntityBadge(log.entityType).slice(1).toLowerCase()}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[12px] text-[#6d6c6b] tabular-nums">
                      {formatActivityTime(log.createdAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-6">
              <EmptyState
                mood="calm"
                title="No recent activity yet"
                description="Actions from the queue desk, patients, and billing will appear here as your clinic runs."
              />
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
