'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CreditCard, FileDown, MessageCircle, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { FilterSelect } from '@/components/ui/filter-select';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PhoneInput, type LookedUpPatient } from '@/components/ui/phone-input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { isValidPaymentRef } from '@/lib/domain';
import { fetchJson } from '@/lib/fetch-json';
import { usePermissions } from '@/lib/use-permissions';
import { useQueueStream } from '@/lib/use-queue-stream';

interface BillingResponse {
  scope?: 'all' | 'today-and-unpaid';
  clinic: {
    upiId: string;
    name: string;
    countryCode: string;
    logoUrl?: string;
    brandColor?: string;
  };
  invoices: Array<{
    id: string;
    invoiceNo: string;
    total: number;
    status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';
    paymentMethod: string | null;
    paymentRef?: string;
    source?: string;
    createdAt?: string;
    patient: { name: string; phone: string; mrn: string };
    queueToken?: { tokenNumber: number; shift: string; dateKey?: string } | null;
  }>;
}

export default function BillingPage() {
  const qc = useQueryClient();
  const { can } = usePermissions();
  const canCreateBilling = can('OPD_BILLING', 'canCreate');
  const canUpdateBilling = can('OPD_BILLING', 'canUpdate');
  const [newOpen, setNewOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<LookedUpPatient | null>(null);
  const [discount, setDiscount] = useState('');
  const [items, setItems] = useState<Array<{ label: string; qty: number; rate: string }>>([
    { label: 'OPD Procedure / Dressing', qty: 1, rate: '500' },
  ]);
  const [newPaymentMethod, setNewPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | null>(null);
  const [newPaymentRef, setNewPaymentRef] = useState('');
  const [settlePick, setSettlePick] = useState<{ invoiceId: string; method: 'UPI' | 'CARD' } | null>(null);
  const [settleRef, setSettleRef] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const discountNum = discount === '' ? 0 : Math.max(0, Number(discount) || 0);
  const validItems = items
    .map((i) => ({ label: i.label.trim(), qty: i.qty, rate: i.rate === '' ? 0 : Number(i.rate) }))
    .filter((i) => i.label && i.qty >= 1 && Number.isFinite(i.rate) && i.rate >= 0);
  const invoiceTotal = Math.max(
    0,
    validItems.reduce((sum, i) => sum + i.qty * i.rate, 0) - discountNum
  );

  useQueueStream({ queryKey: ['billing'] });

  const { data, isLoading, isError, error, refetch } = useQuery<BillingResponse>({
    queryKey: ['billing'],
    queryFn: () => fetchJson<BillingResponse>('/api/billing', { cache: 'no-store' }),
    refetchInterval: 5000,
  });

  const createInvoice = useMutation({
    mutationFn: async () => {
      if (!selectedPatient) throw new Error('Pick a patient first');
      if (validItems.length === 0) throw new Error('Add an item first');
      const paymentRef =
        newPaymentMethod === 'UPI' || newPaymentMethod === 'CARD' ? newPaymentRef.trim() : '';
      if (paymentRef && (newPaymentMethod === 'UPI' || newPaymentMethod === 'CARD') && !isValidPaymentRef(newPaymentMethod, paymentRef)) {
        throw new Error('Enter a valid UTR / payment reference, or leave it blank.');
      }
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: selectedPatient.id,
          items: validItems,
          discount: discountNum,
          markPaid: Boolean(newPaymentMethod),
          paymentMethod: newPaymentMethod,
          paymentRef,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not create invoice');
      }
      return res.json();
    },
    onSuccess: async () => {
      setNewOpen(false);
      setPhone('');
      setSelectedPatient(null);
      setDiscount('');
      setItems([{ label: 'OPD Procedure / Dressing', qty: 1, rate: '500' }]);
      setNewPaymentMethod(null);
      setNewPaymentRef('');
      toast.success('Invoice created');
      await qc.invalidateQueries({ queryKey: ['billing'] });
      await qc.refetchQueries({ queryKey: ['billing'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const settle = useMutation({
    mutationFn: async (payload: {
      invoiceId: string;
      paymentMethod?: 'UPI' | 'CASH' | 'CARD';
      paymentRef?: string;
      undoPaid?: boolean;
    }) => {
      const res = await fetch('/api/billing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not settle invoice');
      }
      return res.json();
    },
    onSuccess: async (_data, payload) => {
      toast.success(payload.undoPaid ? 'Payment undone — invoice is unpaid' : 'Invoice marked as paid');
      setSettlePick(null);
      setSettleRef('');
      await qc.invalidateQueries({ queryKey: ['billing'] });
      await qc.refetchQueries({ queryKey: ['billing'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const allInvoices = data?.invoices ?? [];
  const filteredInvoices = allInvoices.filter((inv) => {
    if (statusFilter === 'PAID' && !(inv.status === 'PAID')) return false;
    if (statusFilter === 'UNPAID' && inv.status !== 'UNPAID' && inv.status !== 'PARTIAL') return false;
    if (dateFilter) {
      let invDateKey = inv.queueToken?.dateKey ?? '';
      if (!invDateKey && inv.createdAt) {
        const d = new Date(inv.createdAt);
        invDateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }
      if (invDateKey !== dateFilter) return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.invoiceNo.toLowerCase().includes(q) ||
      inv.patient.name.toLowerCase().includes(q) ||
      inv.patient.mrn.toLowerCase().includes(q) ||
      inv.patient.phone.toLowerCase().includes(q) ||
      (inv.paymentRef ?? '').toLowerCase().includes(q)
    );
  });
  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== 'ALL' || dateFilter);

  const settleActions = (inv: BillingResponse['invoices'][number]) => {
    const savingThis = settle.isPending && settle.variables?.invoiceId === inv.id;
    if (settlePick?.invoiceId === inv.id) {
      return (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Input
            placeholder="UTR / payment reference (optional)"
            aria-label="UTR / payment reference (optional)"
            value={settleRef}
            onChange={(e) => setSettleRef(e.target.value)}
            maxLength={64}
            className="h-9 w-52 text-[12px]"
          />
          <Button
            size="sm"
            disabled={settle.isPending}
            onClick={() => {
              const ref = settleRef.trim();
              if (ref && !isValidPaymentRef(settlePick.method, ref)) {
                toast.error('Enter a valid UTR / payment reference, or leave it blank.');
                return;
              }
              settle.mutate({ invoiceId: inv.id, paymentMethod: settlePick.method, paymentRef: ref });
            }}
          >
            <AnimatedIcon icon={Check} className="h-3.5 w-3.5" />
            {savingThis ? 'Saving…' : `Paid · ${settlePick.method}`}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={settle.isPending}
            onClick={() => { setSettlePick(null); setSettleRef(''); }}
          >
            Cancel
          </Button>
        </span>
      );
    }
    return (
      <>
        {([
          { label: 'Cash', paymentMethod: 'CASH' },
          { label: 'UPI', paymentMethod: 'UPI' },
          { label: 'Card', paymentMethod: 'CARD' },
        ] as const).map((chip) => (
          <Button
            key={chip.paymentMethod}
            size="sm"
            variant={chip.paymentMethod === 'CASH' ? 'subtle' : undefined}
            disabled={settle.isPending}
            onClick={() => {
              if (chip.paymentMethod === 'CASH') {
                settle.mutate({ invoiceId: inv.id, paymentMethod: 'CASH', paymentRef: '' });
              } else {
                setSettlePick({ invoiceId: inv.id, method: chip.paymentMethod });
                setSettleRef('');
              }
            }}
          >
            {savingThis && chip.paymentMethod === 'CASH' ? 'Saving…' : chip.label}
          </Button>
        ))}
      </>
    );
  };

  const undoPaidButton = (inv: BillingResponse['invoices'][number]) => (
    <Button
      size="sm"
      variant="ghost"
      disabled={settle.isPending}
      onClick={() => settle.mutate({ invoiceId: inv.id, undoPaid: true })}
    >
      {settle.isPending && settle.variables?.invoiceId === inv.id && settle.variables?.undoPaid
        ? 'Saving…'
        : 'Undo paid'}
    </Button>
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] text-[#6d6c6b]">
              Accounts · Sales Invoice · UPI: <code className="text-[#0c0a08]">{data?.clinic.upiId || 'Not set'}</code>
            </p>
            <h1 className="flex flex-wrap items-center gap-2.5 text-[32px] font-normal tracking-[-0.02em] text-[#0c0a08]">
              OPD Billing &amp; PDF Invoices
              {data?.scope === 'today-and-unpaid' && (
                <Badge variant="neutral" className="text-[11px]">Today &amp; unpaid</Badge>
              )}
            </h1>
          </div>
          {canCreateBilling && (
            <Button onClick={() => setNewOpen(true)}>
              <AnimatedIcon icon={Plus} className="h-4 w-4" />
              New Invoice
            </Button>
          )}
        </div>

        {/* Search & Date Picker Filter Bar */}
        {!isLoading && allInvoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-[200px] sm:flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d6c6b]" strokeWidth={1.6} />
              <Input
                className="h-10 bg-white pl-10"
                placeholder="Search invoice, patient, MRN, phone, or UTR…"
                aria-label="Search invoices"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <DatePicker
              value={dateFilter}
              onChange={setDateFilter}
              placeholder="Filter date"
              ariaLabel="Filter invoices by date"
            />

            <FilterSelect
              ariaLabel="Filter invoices by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All status' },
                { value: 'PAID', label: 'Paid' },
                { value: 'UNPAID', label: 'Unpaid' },
              ]}
            />

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setDateFilter('');
                }}
                className="inline-flex h-10 items-center gap-1 rounded-[10px] border border-[#e5e7eb] bg-white px-3 text-[12px] text-[#6d6c6b] transition-colors hover:text-[#0c0a08] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                Clear
              </button>
            )}
          </div>
        )}

        <Card surface="white">
          {isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-6">
              <p className="text-[14px] text-red-700">
                {error instanceof Error ? error.message : 'Failed to load invoices.'}
              </p>
              <Button size="sm" variant="subtle" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <TableRowsSkeleton rows={6} cols={5} />
          ) : allInvoices.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No invoices generated yet"
              description="Invoices are automatically drafted when a Doctor completes an OPD consultation, or you can create a manual invoice."
              actionLabel={canCreateBilling ? 'New Invoice' : undefined}
              onAction={canCreateBilling ? () => setNewOpen(true) : undefined}
            />
          ) : filteredInvoices.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching invoices"
              description="Try adjusting your search query, status, or selected date."
              actionLabel="Clear filters"
              onAction={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
                setDateFilter('');
              }}
            />
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {filteredInvoices.map((inv) => {
                  return (
                    <div key={inv.id} className="rounded-[12px] border border-black/[0.08] p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold tabular-nums text-[14px]">{inv.invoiceNo}</div>
                          <div className="text-[13px] font-medium">{inv.patient.name}</div>
                          <div className="text-[11px] text-[#6d6c6b] tabular-nums">
                            {inv.patient.mrn} · {inv.source === 'QR' ? 'Online' : 'Offline Desk'}
                            {inv.createdAt
                              ? ` · ${new Date(inv.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                              : ''}
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <div className="text-[16px] font-semibold tabular-nums">₹{inv.total}</div>
                          <Badge variant={inv.status === 'PAID' ? 'success' : inv.status === 'VOID' ? 'neutral' : 'ember'}>
                            {inv.status}
                            {inv.paymentMethod ? ` · ${inv.paymentMethod}` : ''}
                          </Badge>
                          {inv.paymentRef ? (
                            <div className="text-[11px] text-[#6d6c6b]">UTR {inv.paymentRef}</div>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <a
                          href={`/api/billing/${inv.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className={buttonVariants({ size: 'sm', variant: 'ghost' })}
                        >
                          <AnimatedIcon icon={FileDown} className="h-3.5 w-3.5" />
                          PDF
                        </a>
                        {canUpdateBilling && (inv.status === 'UNPAID' || inv.status === 'PARTIAL') && settleActions(inv)}
                        {canUpdateBilling && inv.status === 'PAID' && undoPaidButton(inv)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map((inv) => {
                      const invDate = inv.createdAt
                        ? new Date(inv.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : inv.queueToken?.dateKey ?? '—';
                      return (
                        <TableRow key={inv.id}>
                          <TableCell>
                            <div className="font-mono text-[13px] font-normal text-[#0c0a08] tabular-nums">{inv.invoiceNo}</div>
                            <div className="text-[11px] text-[#6d6c6b]">
                              {inv.source === 'QR' ? 'Online' : 'Offline Desk'}
                              {inv.queueToken ? ` · Token #${String(inv.queueToken.tokenNumber).padStart(3, '0')}` : ''}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-[12px] text-[#3f3d3b] tabular-nums">
                            {invDate}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{inv.patient.name}</div>
                            <div className="text-[12px] text-[#6d6c6b] tabular-nums">{inv.patient.mrn}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={inv.status === 'PAID' ? 'success' : inv.status === 'VOID' ? 'neutral' : 'ember'}>
                              {inv.status}
                              {inv.paymentMethod ? ` · ${inv.paymentMethod}` : ''}
                            </Badge>
                            {inv.paymentRef ? (
                              <div className="mt-1 text-[11px] text-[#6d6c6b]">UTR {inv.paymentRef}</div>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right text-[17px] font-semibold tabular-nums">
                            ₹{inv.total}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              <a
                                href={`/api/billing/${inv.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className={buttonVariants({ size: 'sm', variant: 'ghost' })}
                              >
                                <AnimatedIcon icon={FileDown} className="h-3.5 w-3.5" />
                                PDF
                              </a>
                              {canUpdateBilling && (inv.status === 'UNPAID' || inv.status === 'PARTIAL') && settleActions(inv)}
                              {canUpdateBilling && inv.status === 'PAID' && undoPaidButton(inv)}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] pt-3 font-mono text-[11px] text-[#6d6c6b] tabular-nums">
                <span>
                  Showing {filteredInvoices.length} of {allInvoices.length}{' '}
                  {allInvoices.length === 1 ? 'invoice' : 'invoices'}
                </span>
                {dateFilter && <span>Date: {dateFilter}</span>}
              </div>
            </>
          )}
        </Card>

        <Sheet open={newOpen} onOpenChange={setNewOpen}>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>New Invoice</SheetTitle>
              <SheetDescription>Look up a registered patient by 10-digit mobile number.</SheetDescription>
            </SheetHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                createInvoice.mutate();
              }}
            >
              <PhoneInput
                autoFocus
                value={phone}
                onChange={setPhone}
                onPatientFound={setSelectedPatient}
                allowNewPerson={false}
              />
              {selectedPatient && (
                <p className="text-[13px] font-medium text-[#005bab]" role="status">
                  Selected: {selectedPatient.name}
                  {selectedPatient.mrn ? ` · ${selectedPatient.mrn}` : ''}
                </p>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#0c0a08]">Line Items</span>
                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    onClick={() => setItems([...items, { label: '', qty: 1, rate: '' }])}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
                {items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <Input
                      className="col-span-7"
                      placeholder="Service / Item"
                      value={item.label}
                      onChange={(e) => {
                        const copy = [...items];
                        copy[idx].label = e.target.value;
                        setItems(copy);
                      }}
                    />
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="col-span-4 font-mono tabular-nums"
                      placeholder="₹ 0"
                      value={item.rate}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 7);
                        const copy = [...items];
                        copy[idx].rate = clean;
                        setItems(copy);
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Remove line item"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 flex h-10 items-center justify-center rounded-[8px] text-[#6d6c6b] hover:bg-black/5"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {items.length === 0 && (
                <p className="text-[13px] text-[#6d6c6b]">No items yet. Tap Add to add an item.</p>
              )}

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">Discount (₹)</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="0"
                  className="font-mono tabular-nums"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value.replace(/\D/g, '').slice(0, 7))}
                />
              </div>

              <div className="space-y-2">
                <span className="block text-[13px] font-medium text-[#0c0a08]">Payment</span>
                <div className="flex rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] p-1">
                  {([
                    { label: 'Unpaid', method: null },
                    { label: 'Cash', method: 'CASH' },
                    { label: 'UPI', method: 'UPI' },
                    { label: 'Card', method: 'CARD' },
                  ] as const).map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      aria-pressed={newPaymentMethod === chip.method}
                      onClick={() => {
                        setNewPaymentMethod(chip.method);
                        if (chip.method !== 'UPI' && chip.method !== 'CARD') setNewPaymentRef('');
                      }}
                      className={`flex-1 rounded-[7px] py-1.5 text-[12px] font-semibold transition ${
                        newPaymentMethod === chip.method
                          ? 'bg-white text-[#0c0a08] shadow-sm'
                          : 'text-[#3f3d3b]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                {(newPaymentMethod === 'UPI' || newPaymentMethod === 'CARD') && (
                  <Input
                    placeholder="UTR / payment reference (optional)"
                    aria-label="UTR / payment reference (optional)"
                    value={newPaymentRef}
                    onChange={(e) => setNewPaymentRef(e.target.value)}
                    maxLength={64}
                  />
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={createInvoice.isPending || !selectedPatient || validItems.length === 0}
              >
                {createInvoice.isPending
                  ? 'Saving…'
                  : !selectedPatient
                    ? 'Pick a patient first'
                    : validItems.length === 0
                      ? 'Add an item first'
                      : `Create Invoice · ₹${invoiceTotal}`}
              </Button>
            </form>
          </SheetContent>
        </Sheet>
      </div>
    </AppShell>
  );
}
