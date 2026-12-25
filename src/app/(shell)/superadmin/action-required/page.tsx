'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Bell, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

interface ActionRequiredResponse {
  webhookConfigured: boolean;
  totalClinics: number;
  summary: {
    criticalClinics: number;
    expiringClinics: number;
    systemAlerts: number;
  };
  clinicIssues: Array<{
    clinicId: string;
    name: string;
    slug: string;
    plan: string;
    severity: 'CRITICAL' | 'WARN';
    reason: string;
    message: string;
    renewsAt: string;
  }>;
  systemAlerts: Array<{
    id: string;
    clinicName: string;
    clinicSlug: string | null;
    severity: string;
    context: string;
    message: string;
    createdAt: string;
  }>;
}

export default function SuperAdminActionRequiredPage() {
  const [selectedClinic, setSelectedClinic] = useState<string>('ALL');

  const { data, isLoading, refetch, isFetching } = useQuery<ActionRequiredResponse>({
    queryKey: ['superadmin-action-required'],
    queryFn: async () => {
      const res = await fetch('/api/superadmin/action-required');
      if (!res.ok) throw new Error('Failed to load action required items');
      return res.json();
    },
    refetchInterval: 15_000,
  });

  const resolveAlertMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const res = await fetch('/api/superadmin/action-required', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not resolve alert');
      return body;
    },
    onSuccess: () => {
      toast.success('Marked resolved');
      refetch();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const resolveAllMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/superadmin/action-required', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolveAll: true, clinicName: selectedClinic }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not resolve alerts');
      return body as { resolvedCount: number };
    },
    onSuccess: (res) => {
      toast.success(`Resolved ${res.resolvedCount} alert${res.resolvedCount === 1 ? '' : 's'}`);
      refetch();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const testAlertMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/superadmin/action-required', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send test alert');
      return body;
    },
    onSuccess: () => toast.success('Test alert sent to Google Chat'),
    onError: (err: Error) => toast.error(err.message),
  });

  const clinicNames = Array.from(
    new Set([
      ...(data?.clinicIssues.map((i) => i.name) ?? []),
      ...(data?.systemAlerts.map((a) => a.clinicName) ?? []),
    ])
  ).sort();

  const filteredIssues =
    selectedClinic === 'ALL'
      ? (data?.clinicIssues ?? [])
      : (data?.clinicIssues ?? []).filter((i) => i.name === selectedClinic);

  const filteredAlerts =
    selectedClinic === 'ALL'
      ? (data?.systemAlerts ?? [])
      : (data?.systemAlerts ?? []).filter((a) => a.clinicName === selectedClinic);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Clean single header — sidebar handles navigation to Hospitals */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-normal leading-[1.08] tracking-[-0.02em] text-[#0c0a08]">
              Action Required
            </h1>
            <p className="mt-1 text-[14px] text-[#6d6c6b]">
              Renewal issues, suspensions, and system alerts across all hospitals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={data?.webhookConfigured ? 'success' : 'neutral'} dot>
              <Bell className="h-3 w-3" strokeWidth={1.6} />
              {data?.webhookConfigured ? 'Google Chat connected' : 'Webhook not set'}
            </Badge>
            <Button variant="subtle" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw
                className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
                strokeWidth={1.6}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => testAlertMutation.mutate()}
              disabled={testAlertMutation.isPending || !data?.webhookConfigured}
            >
              {testAlertMutation.isPending ? 'Sending…' : 'Send test alert'}
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid gap-4 sm:grid-cols-3">
          {isLoading ? (
            <>
              <Skeleton className="h-24 rounded-[16px]" />
              <Skeleton className="h-24 rounded-[16px]" />
              <Skeleton className="h-24 rounded-[16px]" />
            </>
          ) : (
            <>
              <Card className="p-5">
                <div className="text-[13px] font-medium text-[#6d6c6b]">
                  Suspended / overdue
                </div>
                <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.criticalClinics ?? 0}
                </div>
              </Card>
              <Card className="p-5">
                <div className="text-[13px] font-medium text-[#6d6c6b]">
                  Expiring soon
                </div>
                <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.expiringClinics ?? 0}
                </div>
              </Card>
              <Card className="p-5">
                <div className="text-[13px] font-medium text-[#6d6c6b]">
                  System alerts
                </div>
                <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.systemAlerts ?? 0}
                </div>
              </Card>
            </>
          )}
        </div>

        {/* Clinic filter chips */}
        {clinicNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {['ALL', ...clinicNames].map((name) => {
              const active = selectedClinic === name;
              const count =
                name === 'ALL'
                  ? (data?.clinicIssues.length ?? 0) + (data?.systemAlerts.length ?? 0)
                  : (data?.clinicIssues.filter((i) => i.name === name).length ?? 0) +
                    (data?.systemAlerts.filter((a) => a.clinicName === name).length ?? 0);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedClinic(name)}
                  className={`inline-flex h-8 items-center gap-2 rounded-[6px] border px-3 text-[12px] font-normal transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0c0a08] bg-[#e4f222] text-[#0c0a08]'
                      : 'border-[#e5e7eb] bg-white text-[#0c0a08] hover:border-[#0c0a08]/40 hover:bg-[#f4f2f0]'
                  }`}
                >
                  <span className="truncate">{name === 'ALL' ? 'All hospitals' : name}</span>
                  <span
                    className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                      active
                        ? 'bg-[#0c0a08] text-[#e4f222]'
                        : 'bg-[#f4f2f0] text-[#6d6c6b]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Hospital Alerts */}
        <Card className="space-y-4">
          <h2 className="text-[16px] font-semibold text-[#0c0a08]">
            Hospital alerts{' '}
            <span className="font-normal text-[#6d6c6b] tabular-nums">
              ({data?.totalClinics ?? 0} monitored)
            </span>
          </h2>
          {!isLoading && filteredIssues.length === 0 ? (
            <EmptyState
              mood="calm"
              title="All hospitals look healthy"
              description="No clinics are suspended, overdue, or expiring within the next 7 days."
            />
          ) : (
            <div className="divide-y divide-[#e5e7eb]/80">
              {filteredIssues.map((item) => (
                <div
                  key={item.clinicId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-[14px]"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-medium text-[#0c0a08]">
                      {item.severity === 'CRITICAL' ? (
                        <AlertTriangle className="h-4 w-4 text-[#f26052]" strokeWidth={1.6} />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-[#ffa64d]" strokeWidth={1.6} />
                      )}
                      <span>{item.name}</span>
                      <Badge variant={item.severity === 'CRITICAL' ? 'ember' : 'marigold'}>
                        {item.reason}
                      </Badge>
                    </div>
                    <p className="text-[13px] text-[#6d6c6b]">{item.message}</p>
                  </div>
                  <Badge variant="neutral">{item.plan}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* System Error Feed */}
        <Card className="space-y-4 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] pb-3.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-normal text-[#0c0a08]">System error feed</h2>
              {filteredAlerts.length > 0 && (
                <span className="rounded-[4px] bg-[#f4f2f0] px-1.5 py-0.5 font-mono text-[10px] text-[#6d6c6b] tabular-nums">
                  {filteredAlerts.length}
                </span>
              )}
            </div>
            {filteredAlerts.length > 0 && (
              <Button
                variant="subtle"
                size="sm"
                disabled={resolveAllMutation.isPending || resolveAlertMutation.isPending}
                onClick={() => resolveAllMutation.mutate()}
              >
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                {resolveAllMutation.isPending ? 'Resolving…' : 'Mark all resolved'}
              </Button>
            )}
          </div>
          {!isLoading && filteredAlerts.length === 0 ? (
            <EmptyState
              mood="calm"
              title="No system errors logged"
              description="Unhandled API errors and critical anomalies across all clinics will appear here."
            />
          ) : (
            <div className="divide-y divide-[#e5e7eb]">
              {filteredAlerts.map((alert) => {
                const compact = alert.message.replace(/\s+/g, ' ').trim();
                const shortMsg = compact.length > 140 ? `${compact.slice(0, 140)}…` : compact;
                return (
                  <div
                    key={alert.id}
                    className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={alert.severity === 'CRITICAL' ? 'ember' : 'neutral'}>
                          {alert.severity}
                        </Badge>
                        <span className="text-[13px] text-[#0c0a08]">{alert.context}</span>
                        <span className="text-[12px] text-[#6d6c6b]">· {alert.clinicName}</span>
                      </div>
                      <details className="group">
                        <summary className="cursor-pointer list-none font-mono text-[12px] leading-relaxed text-[#6d6c6b] break-all hover:text-[#0c0a08]">
                          <span className="line-clamp-2">{shortMsg}</span>
                          {compact.length > 140 && (
                            <span className="mt-1 inline-block text-[11px] font-sans text-[#0c0a08] underline underline-offset-2 group-open:hidden">
                              Show details
                            </span>
                          )}
                        </summary>
                        {compact.length > 140 && (
                          <pre className="mt-2 max-h-40 overflow-auto rounded-[8px] border border-[#e5e7eb] bg-[#f4f2f0] p-2.5 font-mono text-[11px] leading-relaxed text-[#3f3d3b] whitespace-pre-wrap break-all">
                            {alert.message}
                          </pre>
                        )}
                      </details>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-2">
                      <span className="font-mono text-[11px] text-[#6d6c6b] tabular-nums">
                        {new Date(alert.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <Button
                        variant="subtle"
                        size="sm"
                        disabled={resolveAlertMutation.isPending || resolveAllMutation.isPending}
                        onClick={() => resolveAlertMutation.mutate(alert.id)}
                      >
                        Resolve
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
