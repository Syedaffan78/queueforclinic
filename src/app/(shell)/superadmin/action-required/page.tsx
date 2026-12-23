'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Bell, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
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
      toast.success('Marked resolved and notified Google Chat');
      refetch();
    },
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

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/superadmin"
              className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#615d59] hover:text-[#111111]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Super Admin
            </Link>
            <h1 className="text-[32px] font-bold leading-tight tracking-[-0.02em] text-[#111111]">
              Action Required
            </h1>
            <p className="mt-1 text-[14px] text-[#615d59]">
              Every hospital’s renewal issues, suspensions, and system error alerts connected to Google Chat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={data?.webhookConfigured ? 'success' : 'neutral'}>
              <Bell className="mr-1.5 h-3.5 w-3.5" />
              {data?.webhookConfigured ? 'Google Chat Connected' : 'Webhook Not Set'}
            </Badge>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => testAlertMutation.mutate()}
              disabled={testAlertMutation.isPending || !data?.webhookConfigured}
            >
              {testAlertMutation.isPending ? 'Sending…' : 'Send Test Alert'}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {isLoading ? (
            <>
              <Skeleton className="h-28 rounded-[12px]" />
              <Skeleton className="h-28 rounded-[12px]" />
              <Skeleton className="h-28 rounded-[12px]" />
            </>
          ) : (
            <>
              <Card surface="white">
                <span className="text-[13px] font-medium text-[#615d59]">Suspended / Overdue</span>
                <div className="mt-3 text-[34px] font-bold leading-none text-[#111111] tabular-nums">
                  {data?.summary.criticalClinics ?? 0}
                </div>
              </Card>
              <Card surface="white">
                <span className="text-[13px] font-medium text-[#615d59]">Expiring Soon</span>
                <div className="mt-3 text-[34px] font-bold leading-none text-[#111111] tabular-nums">
                  {data?.summary.expiringClinics ?? 0}
                </div>
              </Card>
              <Card surface="white">
                <span className="text-[13px] font-medium text-[#615d59]">Recent System Alerts</span>
                <div className="mt-3 text-[34px] font-bold leading-none text-[#111111] tabular-nums">
                  {data?.summary.systemAlerts ?? 0}
                </div>
              </Card>
            </>
          )}
        </div>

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
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${
                    active
                      ? 'border-[#0066e8] bg-[#0066e8] text-white'
                      : 'border-black/[0.08] bg-white text-[#111111] hover:border-black/20'
                  }`}
                >
                  <span>{name === 'ALL' ? 'All Hospitals' : name}</span>
                  <span className={`tabular-nums ${active ? 'text-white/85' : 'text-[#757575]'}`}>{count}</span>
                </button>
              );
            })}
          </div>
        )}

        <Card surface="white" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-[#111111]">
              Hospital Alerts ({data?.totalClinics ?? 0} clinics monitored)
            </h2>
            <Link href="/superadmin" className={buttonVariants({ variant: 'subtle', size: 'sm' })}>
              Manage Clinics
            </Link>
          </div>
          {!isLoading && filteredIssues.length === 0 ? (
            <EmptyState
              mood="calm"
              title="All hospitals look healthy"
              description="No clinics are suspended, overdue, or expiring within the next 7 days."
            />
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {filteredIssues.map((item) => (
                <div key={item.clinicId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px]">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-medium text-[#111111]">
                      {item.severity === 'CRITICAL' ? (
                        <AlertTriangle className="h-4 w-4 text-[#e32d14]" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-[#e89d01]" />
                      )}
                      {item.name}
                      <Badge variant={item.severity === 'CRITICAL' ? 'dark' : 'neutral'}>{item.reason}</Badge>
                    </div>
                    <p className="text-[13px] text-[#615d59]">{item.message}</p>
                  </div>
                  <span className="text-[12px] text-[#757575] tabular-nums">{item.plan}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card surface="white" className="space-y-4">
          <h2 className="text-[18px] font-semibold text-[#111111]">System Error & Anomaly Feed</h2>
          {!isLoading && filteredAlerts.length === 0 ? (
            <EmptyState
              mood="calm"
              title="No system errors logged"
              description="Unhandled API errors and critical anomalies across all clinics will appear here and trigger Google Chat alerts."
            />
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {filteredAlerts.map((alert) => (
                <div key={alert.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-[14px]">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-medium text-[#111111]">
                      <Badge variant={alert.severity === 'CRITICAL' ? 'dark' : 'neutral'}>{alert.severity}</Badge>
                      <span>{alert.context}</span>
                      <span className="text-[12px] font-normal text-[#757575]">· {alert.clinicName}</span>
                    </div>
                    <p className="text-[13px] text-[#615d59]">{alert.message}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[12px] text-[#757575] tabular-nums">
                      {new Date(alert.createdAt).toLocaleString()}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={resolveAlertMutation.isPending}
                      onClick={() => resolveAlertMutation.mutate(alert.id)}
                    >
                      Mark Resolved
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
