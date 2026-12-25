'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw, Search, ShieldCheck, UserCheck, Users, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterSelect } from '@/components/ui/filter-select';
import { Input } from '@/components/ui/input';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { fetchJson } from '@/lib/fetch-json';

interface AdminRow {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isSignedIn: boolean;
  isYou: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AdminsResponse {
  summary: {
    total: number;
    activeAccounts: number;
    inactiveAccounts: number;
    currentlySignedIn: number;
  };
  admins: AdminRow[];
}

export default function SuperAdminsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SIGNED_IN' | 'INACTIVE'>('ALL');
  const [confirmTarget, setConfirmTarget] = useState<AdminRow | null>(null);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery<AdminsResponse>({
    queryKey: ['superadmin-admins'],
    queryFn: () => fetchJson<AdminsResponse>('/api/superadmin/admins', { cache: 'no-store' }),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });

  const toggleStatus = useMutation({
    mutationFn: async (payload: { adminId: string; isActive: boolean }) => {
      const res = await fetch('/api/superadmin/admins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Could not update admin');
      return body;
    },
    onSuccess: (_res, vars) => {
      toast.success(vars.isActive ? 'Admin reactivated' : 'Admin deactivated and signed out');
      setConfirmTarget(null);
      qc.invalidateQueries({ queryKey: ['superadmin-admins'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const allAdmins = data?.admins ?? [];
  const filtered = allAdmins.filter((a) => {
    if (statusFilter === 'ACTIVE' && !a.isActive) return false;
    if (statusFilter === 'SIGNED_IN' && !a.isSignedIn) return false;
    if (statusFilter === 'INACTIVE' && a.isActive) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q);
  });

  return (
    <AppShell>
      <div className="space-y-6 py-2">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e7eb] pb-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              Platform · Access Control
            </p>
            <h1 className="mt-1 text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-[#0c0a08]">
              Super Admins
            </h1>
          </div>
          <Button
            type="button"
            variant="subtle"
            size="sm"
            disabled={isFetching}
            onClick={() => refetch()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} strokeWidth={1.6} />
            Refresh
          </Button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-[16px]" />)
          ) : (
            <>
              <Card surface="white" className="border-[#0c0a08]">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                    Total Admins
                  </span>
                  <Users className="h-4 w-4 text-[#0c0a08]" strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[32px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.total ?? 0}
                </p>
              </Card>

              <Card surface="white">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                    Active Accounts
                  </span>
                  <UserCheck className="h-4 w-4 text-[#15803d]" strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[32px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.activeAccounts ?? 0}
                </p>
              </Card>

              <Card surface="white">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                    Signed In Now
                  </span>
                  <ShieldCheck className="h-4 w-4 text-[#0c0a08]" strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[32px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.currentlySignedIn ?? 0}
                </p>
              </Card>

              <Card surface="white">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                    Inactive
                  </span>
                  <UserX className="h-4 w-4 text-[#6d6c6b]" strokeWidth={1.6} />
                </div>
                <p className="mt-3 text-[32px] font-normal leading-none text-[#0c0a08] tabular-nums">
                  {data?.summary.inactiveAccounts ?? 0}
                </p>
              </Card>
            </>
          )}
        </div>

        {/* Filter Bar */}
        {!isLoading && allAdmins.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-[200px] sm:flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d6c6b]"
                strokeWidth={1.6}
              />
              <Input
                className="h-10 bg-white pl-10"
                placeholder="Search admin name or email…"
                aria-label="Search admins"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <FilterSelect
              ariaLabel="Filter admins by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All admins' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'SIGNED_IN', label: 'Signed in' },
                { value: 'INACTIVE', label: 'Inactive' },
              ]}
            />
          </div>
        )}

        {/* Directory Card */}
        <Card surface="white">
          {isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-6">
              <p className="text-[14px] text-red-700">
                {error instanceof Error ? error.message : 'Unable to load admins.'}
              </p>
              <Button size="sm" variant="subtle" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <TableRowsSkeleton rows={4} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title={search || statusFilter !== 'ALL' ? 'No matching admins' : 'No super admins found'}
              description="Try clearing your search or status filter."
              actionLabel={search || statusFilter !== 'ALL' ? 'Clear filters' : undefined}
              onAction={
                search || statusFilter !== 'ALL'
                  ? () => {
                      setSearch('');
                      setStatusFilter('ALL');
                    }
                  : undefined
              }
            />
          ) : (
            <>
              {/* Mobile card list */}
              <div className="space-y-2.5 md:hidden">
                {filtered.map((a) => (
                  <div key={a.id} className="rounded-[12px] border border-[#e5e7eb] bg-white p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[14px] font-normal text-[#0c0a08]">{a.name}</span>
                          {a.isYou && <Badge variant="blue">You</Badge>}
                        </div>
                        <p className="truncate font-mono text-[12px] text-[#6d6c6b]">{a.email}</p>
                      </div>
                      <Badge variant={a.isActive ? 'success' : 'neutral'}>
                        {a.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] pt-2.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={a.isSignedIn ? 'dark' : 'neutral'}>
                          {a.isSignedIn ? 'Online' : 'Offline'}
                        </Badge>
                        <span className="font-mono text-[11px] text-[#6d6c6b] tabular-nums">
                          {new Date(a.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      {!a.isYou && (
                        <Button
                          type="button"
                          size="sm"
                          variant={a.isActive ? 'danger' : 'subtle'}
                          onClick={() => setConfirmTarget(a)}
                        >
                          {a.isActive ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Admin</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Session</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#1a1919] text-[12px] font-normal uppercase text-[#e4f222]">
                              {a.name.slice(0, 1)}
                            </span>
                            <span className="text-[14px] font-normal text-[#0c0a08]">{a.name}</span>
                            {a.isYou && <Badge variant="blue">You</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[13px] text-[#3f3d3b]">{a.email}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant={a.isActive ? 'success' : 'neutral'}>
                            {a.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <Badge variant={a.isSignedIn ? 'dark' : 'neutral'}>
                            {a.isSignedIn ? 'Online' : 'Offline'}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[12px] text-[#6d6c6b] tabular-nums">
                          {new Date(a.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right">
                          {a.isYou ? (
                            <span className="text-[12px] text-[#6d6c6b]">Current</span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant={a.isActive ? 'danger' : 'subtle'}
                              onClick={() => setConfirmTarget(a)}
                            >
                              {a.isActive ? 'Deactivate' : 'Reactivate'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] pt-3 font-mono text-[11px] text-[#6d6c6b] tabular-nums">
                <span>
                  Showing {filtered.length} of {allAdmins.length}{' '}
                  {allAdmins.length === 1 ? 'admin' : 'admins'}
                </span>
                <span>Auto-refreshes every 20s</span>
              </div>
            </>
          )}
        </Card>

        {/* Deactivate / Reactivate Confirmation Dialog */}
        <Dialog
          open={Boolean(confirmTarget)}
          onOpenChange={(open) => !toggleStatus.isPending && !open && setConfirmTarget(null)}
        >
          <DialogContent className="max-w-sm p-5">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-normal text-[#0c0a08]">
                {confirmTarget?.isActive ? 'Deactivate admin?' : 'Reactivate admin?'}
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#6d6c6b]">
                {confirmTarget?.isActive
                  ? `${confirmTarget.name} (${confirmTarget.email}) will be signed out immediately and blocked from logging in.`
                  : `Restore Super Admin access for ${confirmTarget?.name} (${confirmTarget?.email})?`}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="subtle"
                size="sm"
                disabled={toggleStatus.isPending}
                onClick={() => setConfirmTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant={confirmTarget?.isActive ? 'danger' : 'primary'}
                disabled={toggleStatus.isPending}
                onClick={() => {
                  if (!confirmTarget) return;
                  toggleStatus.mutate({ adminId: confirmTarget.id, isActive: !confirmTarget.isActive });
                }}
              >
                {toggleStatus.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {confirmTarget?.isActive ? 'Deactivate' : 'Reactivate'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
