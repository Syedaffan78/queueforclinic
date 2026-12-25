'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Eye, FileDown, Phone, Plus, Printer, Receipt, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PhoneInput, type LookedUpPatient, type PatientFoundMeta } from '@/components/ui/phone-input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { hasReportsPlan, isValidPhone10 } from '@/lib/domain';
import { fetchJson } from '@/lib/fetch-json';
import { usePermissions } from '@/lib/use-permissions';
import { useQueueStream } from '@/lib/use-queue-stream';

interface PatientRow {
  id: string;
  mrn: string;
  name: string;
  phone: string;
  preferredLang: string;
  _count: { queueTokens: number; invoices: number };
}

interface PatientInvoice {
  id: string;
  invoiceNo: string;
  total: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID';
  paymentMethod: string | null;
  createdAt?: string;
  patient: { id: string; name: string; phone: string; mrn: string };
}

function statusBadgeVariant(status: PatientInvoice['status']): 'success' | 'ember' | 'neutral' {
  if (status === 'PAID') return 'success';
  if (status === 'UNPAID') return 'ember';
  return 'neutral';
}

function ThermalReceipt({
  invoice,
  clinicName,
  patientName,
  patientMrn,
}: {
  invoice: PatientInvoice;
  clinicName: string;
  patientName: string;
  patientMrn: string;
}) {
  const dateLabel = invoice.createdAt
    ? new Date(invoice.createdAt).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  // Deterministic barcode bar pattern derived from invoice number
  const bars = Array.from({ length: 28 }, (_, i) => {
    const code = invoice.invoiceNo.charCodeAt(i % invoice.invoiceNo.length);
    return (code + i * 7) % 3 === 0 ? 'w-[3px]' : (code + i) % 2 === 0 ? 'w-[2px]' : 'w-[1px]';
  });

  return (
    <div className="mx-auto w-full max-w-[320px]">
      {/* Printer Slot Head (dqnamo.com/lab/receipt-printer inspired) */}
      <div className="rounded-t-[14px] bg-[#1a1919] px-4 pt-3.5 pb-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#e4f222]" aria-hidden="true" />
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#a3a2a1]">
              Thermal Receipt
            </span>
          </div>
          <Printer className="h-3.5 w-3.5 text-[#a3a2a1]" strokeWidth={1.6} />
        </div>
        <div className="mt-2.5 h-2 rounded-full bg-[#0c0a08] shadow-[inset_0_2px_4px_rgba(0,0,0,0.8)]" />
      </div>

      {/* Emerging Paper Roll */}
      <div className="relative -mt-1 px-2.5">
        <div
          className="border-x border-[#e5e7eb] bg-white px-5 pt-5 pb-6 font-mono text-[#0c0a08] shadow-[0_8px_24px_-12px_rgba(12,10,8,0.18)]"
          style={{
            backgroundImage:
              'linear-gradient(135deg, #f4f2f0 25%, transparent 25%), linear-gradient(225deg, #f4f2f0 25%, transparent 25%)',
            backgroundPosition: 'bottom left, bottom left',
            backgroundSize: '12px 12px',
            backgroundRepeat: 'repeat-x',
          }}
        >
          {/* Clinic Header */}
          <div className="text-center">
            <p className="text-[13px] font-normal uppercase tracking-[0.08em] text-[#0c0a08]">
              {clinicName}
            </p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-[#6d6c6b]">
              OPD Payment Receipt
            </p>
          </div>

          <div className="my-3.5 border-t border-dashed border-[#d3d3d3]" />

          {/* Meta Rows */}
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">RECEIPT</span>
              <span className="text-right tabular-nums">{invoice.invoiceNo}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">DATE</span>
              <span className="text-right tabular-nums">{dateLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">PATIENT</span>
              <span className="truncate text-right">{patientName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">MRN</span>
              <span className="text-right tabular-nums">{patientMrn}</span>
            </div>
          </div>

          <div className="my-3.5 border-t border-dashed border-[#d3d3d3]" />

          {/* Line Summary */}
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">OPD Consultation</span>
              <span className="tabular-nums">₹{invoice.total.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#6d6c6b]">MODE</span>
              <span>{invoice.paymentMethod ?? 'UNPAID'}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[#6d6c6b]">STATUS</span>
              <Badge variant={statusBadgeVariant(invoice.status)} className="px-1.5 py-0 text-[10px]">
                {invoice.status}
              </Badge>
            </div>
          </div>

          <div className="my-3.5 border-t border-dashed border-[#0c0a08]" />

          {/* Total */}
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] uppercase tracking-[0.06em] text-[#6d6c6b]">Total</span>
            <span className="text-[22px] font-normal leading-none tracking-[-0.02em] text-[#0c0a08] tabular-nums">
              ₹{invoice.total.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="my-4 border-t border-dashed border-[#d3d3d3]" />

          {/* Barcode strip */}
          <div className="flex flex-col items-center gap-1.5 pb-1">
            <div className="flex h-7 items-stretch gap-[2px]" aria-hidden="true">
              {bars.map((w, i) => (
                <span key={i} className={`${w} ${i % 2 === 0 ? 'bg-[#0c0a08]' : 'bg-transparent'}`} />
              ))}
            </div>
            <span className="text-[9px] tracking-[0.14em] text-[#6d6c6b] tabular-nums">
              {invoice.invoiceNo}
            </span>
            <span className="text-[10px] text-[#6d6c6b]">Thank you · Get well soon</span>
          </div>
        </div>
      </div>

      {/* Download PDF CTA */}
      <div className="mt-3 flex justify-center">
        <a
          href={`/api/billing/${invoice.id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[6px] border border-[#0c0a08] bg-white px-4 text-[13px] font-normal text-[#0c0a08] transition-colors hover:bg-[#e4f222]"
        >
          <FileDown className="h-4 w-4" strokeWidth={1.6} />
          Download PDF Receipt
        </a>
      </div>
    </div>
  );
}

export default function PatientsPage() {
  const qc = useQueryClient();
  const { can, data: meData } = usePermissions();
  const canCreatePatient = can('PATIENT_MASTER', 'canCreate');
  const canDeletePatient = can('PATIENT_MASTER', 'canDelete');
  const showBilling = hasReportsPlan(meData?.clinic?.plan);
  const [q, setQ] = useState('');
  const [openNew, setOpenNew] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientRow | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<PatientInvoice | null>(null);
  const [billDateFilter, setBillDateFilter] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [allergies, setAllergies] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useQueueStream({ queryKey: ['patients'] });

  const { data, isLoading, isError, error, refetch } = useQuery<{ patients: PatientRow[] }>({
    queryKey: ['patients', q],
    queryFn: () => fetchJson<{ patients: PatientRow[] }>(`/api/patients?q=${encodeURIComponent(q)}`),
    refetchInterval: 8000,
  });

  const {
    data: billingData,
    isLoading: billingLoading,
    isError: billingError,
    refetch: refetchBilling,
  } = useQuery<{ invoices: PatientInvoice[] }>({
    queryKey: ['billing'],
    queryFn: () => fetchJson<{ invoices: PatientInvoice[] }>('/api/billing', { cache: 'no-store' }),
    enabled: Boolean(selectedPatient && showBilling),
  });

  const selectedInvoices = selectedPatient
    ? (billingData?.invoices ?? []).filter((inv) => {
        if (inv.patient.id !== selectedPatient.id) return false;
        if (!billDateFilter) return true;
        if (!inv.createdAt) return false;
        const d = new Date(inv.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return key === billDateFilter;
      })
    : [];

  const savePatient = useMutation({
    mutationFn: async () => {
      setFormError('');
      if (!isValidPhone10(phone)) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }
      if (name.trim().length < 2) {
        throw new Error('Full name must be at least 2 characters.');
      }
      const parsedAge = age ? Number(age) : undefined;
      if (parsedAge !== undefined && (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120)) {
        throw new Error('Age must be between 0 and 120.');
      }
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone,
          age: parsedAge,
          allergies,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      setOpenNew(false);
      setPhone('');
      setName('');
      setAge('');
      setAllergies('');
      setFormError('');
      qc.invalidateQueries({ queryKey: ['patients'] });
      toast.success('Patient record saved');
    },
    onError: (err: Error) => {
      setFormError(err.message);
      toast.error(err.message);
    },
  });

  const deletePatient = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/patients?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || 'Could not delete patient');
      }
      return res.json();
    },
    onSuccess: (_res, id) => {
      setConfirmDeleteId(null);
      if (selectedPatient?.id === id) setSelectedPatient(null);
      qc.invalidateQueries({ queryKey: ['patients'] });
      toast.success('Patient deleted');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleFound = (p: LookedUpPatient | null, meta?: PatientFoundMeta) => {
    if (p) {
      setName(p.name);
      setAge(p.age != null ? String(p.age) : '');
      setAllergies(p.allergies ?? '');
      return;
    }
    setAge('');
    setAllergies('');
    if (meta?.cleared || (meta?.newPerson && !meta.keepName)) setName('');
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e7eb] pb-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              Healthcare · Patient Master Index
            </p>
            <h1 className="mt-1 text-[32px] font-normal tracking-[-0.02em] text-[#0c0a08]">Patients</h1>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6d6c6b]" />
              <Input
                className="pl-10"
                placeholder="Search name, phone, MRN…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            {canCreatePatient && (
              <Button onClick={() => setOpenNew(true)}>
                <AnimatedIcon icon={Plus} className="h-4 w-4" />
                Register Patient
              </Button>
            )}
          </div>
        </div>

        <Card surface="white">
          {isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 py-6">
              <p className="text-[14px] text-red-700">
                {error instanceof Error ? error.message : 'Failed to load patients.'}
              </p>
              <Button size="sm" variant="subtle" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : isLoading ? (
            <TableRowsSkeleton rows={6} cols={4} />
          ) : (data?.patients ?? []).length === 0 ? (
            <EmptyState
              icon={Users}
              illustration={q ? 'mascot' : 'reception'}
              mood={q ? 'search' : 'calm'}
              title={q ? 'No matching patients' : 'No patient records found yet'}
              description={
                q
                  ? `No patient matched "${q}". Try another 10-digit phone number or register a new patient.`
                  : 'Register your first patient or issue an OPD token — records are automatically linked by 10-digit mobile number.'
              }
              actionLabel={canCreatePatient ? 'Register Patient' : undefined}
              onAction={canCreatePatient ? () => setOpenNew(true) : undefined}
            />
          ) : (
            <>
              {/* Mobile card list (zero horizontal table clipping at 375px) */}
              <div className="space-y-2.5 md:hidden">
                {(data?.patients ?? []).map((p) => {
                  const isConfirming = confirmDeleteId === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPatient(p)}
                      className="rounded-[12px] border border-[#e5e7eb] bg-white p-3.5 transition-colors active:bg-[#f4f2f0] cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] text-[#6d6c6b] tabular-nums">{p.mrn}</div>
                          <div className="truncate text-[15px] font-normal text-[#0c0a08]">{p.name}</div>
                          <div className="mt-0.5 font-mono text-[12px] text-[#3f3d3b] tabular-nums">{p.phone}</div>
                        </div>
                        {canDeletePatient && (
                          <div onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="subtle"
                              size="sm"
                              aria-label={`Delete ${p.name}`}
                              onClick={() => setConfirmDeleteId(isConfirming ? null : p.id)}
                              className="h-9 w-9 p-0 text-[var(--color-vermillion)] hover:bg-[#f26052]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <Badge variant="blue">{p._count.queueTokens} {p._count.queueTokens === 1 ? 'visit' : 'visits'}</Badge>
                        {showBilling && (
                          <Badge variant="neutral">{p._count.invoices} {p._count.invoices === 1 ? 'bill' : 'bills'}</Badge>
                        )}
                      </div>
                      {canDeletePatient && isConfirming && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#f26052]/5 p-2.5 text-[12px]"
                        >
                          <span className="text-[#0c0a08]">Delete {p.name}?</span>
                          <div className="flex items-center gap-1.5">
                            <Button type="button" variant="subtle" size="sm" onClick={() => setConfirmDeleteId(null)}>
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={deletePatient.isPending}
                              onClick={() => deletePatient.mutate(p.id)}
                              className="bg-[var(--color-vermillion)] text-white hover:bg-[#c8230e]"
                            >
                              {deletePatient.isPending ? 'Deleting…' : 'Delete'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden overflow-x-auto md:block">
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>MRN</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead className="text-right">History</TableHead>
                  {canDeletePatient && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.patients ?? []).map((p) => {
                  const isConfirming = confirmDeleteId === p.id;
                  return (
                    <Fragment key={p.id}>
                      <TableRow
                        className="cursor-pointer transition-colors hover:bg-[#f4f2f0]/70"
                        onClick={() => setSelectedPatient(p)}
                      >
                        <TableCell className="font-mono text-[12px] text-[#6d6c6b] tabular-nums">{p.mrn}</TableCell>
                        <TableCell className="text-[14px] font-normal text-[#0c0a08]">{p.name}</TableCell>
                        <TableCell className="font-mono text-[13px] text-[#3f3d3b] tabular-nums">{p.phone}</TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1.5">
                            <Badge variant="blue">{p._count.queueTokens} {p._count.queueTokens === 1 ? 'visit' : 'visits'}</Badge>
                            {showBilling && (
                              <Badge variant="neutral">{p._count.invoices} {p._count.invoices === 1 ? 'bill' : 'bills'}</Badge>
                            )}
                          </div>
                        </TableCell>
                        {canDeletePatient && (
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <Button
                              type="button"
                              variant="subtle"
                              size="sm"
                              aria-label={`Delete ${p.name}`}
                              onClick={() => setConfirmDeleteId(isConfirming ? null : p.id)}
                              className="h-8 px-2.5 text-[var(--color-vermillion)] hover:bg-[#f26052]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                      {canDeletePatient && isConfirming && (
                        <TableRow className="animate-reveal-mask bg-[#f26052]/5">
                          <TableCell colSpan={5} className="py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                              <span className="font-medium text-[var(--color-charcoal)]">
                                Delete <strong>{p.name}</strong> ({p.mrn}) and their visit history?
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="subtle"
                                  size="sm"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={deletePatient.isPending}
                                  onClick={() => deletePatient.mutate(p.id)}
                                  className="bg-[var(--color-vermillion)] text-white hover:bg-[#c8230e]"
                                >
                                  {deletePatient.isPending ? 'Deleting…' : 'Confirm Delete'}
                                </Button>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
            </div>
            </>
          )}
        </Card>

        {/* Patient Detail Sheet with Sequential Bill Cards + On-Demand Receipt Printer Preview */}
        <Sheet
          open={Boolean(selectedPatient)}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedPatient(null);
              setPreviewInvoice(null);
              setBillDateFilter('');
            }
          }}
        >
          <SheetContent className="w-full overflow-y-auto bg-[#f4f2f0] sm:max-w-md">
            {selectedPatient && (
              <div className="space-y-5">
                <SheetHeader className="border-b border-[#e5e7eb] pb-4 text-left">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#1a1919] text-[16px] font-normal uppercase text-[#e4f222]"
                    >
                      {selectedPatient.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center rounded-[6px] border border-[#e5e7eb] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b] tabular-nums">
                        {selectedPatient.mrn}
                      </span>
                      <SheetTitle className="mt-1 truncate text-[20px] font-normal leading-tight text-[#0c0a08]">
                        {selectedPatient.name}
                      </SheetTitle>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <a
                          href={`tel:${selectedPatient.phone}`}
                          className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[#3f3d3b] hover:text-[#0c0a08] tabular-nums"
                        >
                          <Phone className="h-3.5 w-3.5" strokeWidth={1.6} />
                          {selectedPatient.phone}
                        </a>
                        <button
                          type="button"
                          aria-label="Copy phone number"
                          onClick={() => {
                            navigator.clipboard?.writeText(selectedPatient.phone);
                            toast.success('Phone copied');
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-white text-[#6d6c6b] hover:text-[#0c0a08] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" strokeWidth={1.6} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="rounded-[12px] border border-[#e5e7eb] bg-white px-3 py-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">Visits</p>
                      <p className="mt-1 text-[20px] font-normal leading-none text-[#0c0a08] tabular-nums">
                        {selectedPatient._count.queueTokens}
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[#e5e7eb] bg-white px-3 py-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">Bills</p>
                      <p className="mt-1 text-[20px] font-normal leading-none text-[#0c0a08] tabular-nums">
                        {showBilling ? selectedPatient._count.invoices : '—'}
                      </p>
                    </div>
                    <div className="rounded-[12px] border border-[#e5e7eb] bg-white px-3 py-2.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">Billed</p>
                      <p className="mt-1 truncate text-[20px] font-normal leading-none text-[#0c0a08] tabular-nums">
                        {showBilling
                          ? `₹${selectedInvoices.reduce((acc, inv) => acc + inv.total, 0).toLocaleString('en-IN')}`
                          : '—'}
                      </p>
                    </div>
                  </div>
                </SheetHeader>

                {previewInvoice ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(null)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[#e5e7eb] bg-white px-3 text-[12px] font-normal text-[#0c0a08] transition-colors hover:bg-[#f4f2f0] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
                        Back to bills
                      </button>
                      <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                        Receipt Preview
                      </span>
                    </div>

                    <ThermalReceipt
                      invoice={previewInvoice}
                      clinicName={meData?.clinic?.name ?? 'QueueForClinic'}
                      patientName={selectedPatient.name}
                      patientMrn={selectedPatient.mrn}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                        <Receipt className="h-3.5 w-3.5" strokeWidth={1.6} />
                        Invoices &amp; Bills
                      </h3>
                      {showBilling && (
                        <DatePicker
                          value={billDateFilter}
                          onChange={setBillDateFilter}
                          placeholder="Filter date"
                          align="right"
                          ariaLabel="Filter bills by date"
                        />
                      )}
                    </div>

                    {!showBilling ? (
                      <div className="rounded-[12px] border border-[#e5e7eb] bg-white p-4 text-[13px] text-[#6d6c6b]">
                        Invoice history and PDF receipts are available on the Pro and Ultra plans.
                      </div>
                    ) : billingError ? (
                      <div className="flex items-center justify-between gap-3 rounded-[12px] border border-red-200 bg-red-50/60 p-4 text-[13px] text-red-700">
                        <span>Could not load invoices.</span>
                        <Button size="sm" variant="subtle" onClick={() => refetchBilling()}>
                          Retry
                        </Button>
                      </div>
                    ) : billingLoading ? (
                      <div className="space-y-2.5">
                        <Skeleton className="h-20 w-full rounded-[12px]" />
                        <Skeleton className="h-20 w-full rounded-[12px]" />
                      </div>
                    ) : selectedInvoices.length === 0 ? (
                      <div className="rounded-[12px] border border-[#e5e7eb] bg-white px-4 py-8 text-center text-[13px] text-[#6d6c6b]">
                        {billDateFilter
                          ? `No receipts found on ${billDateFilter}.`
                          : `No recent receipts found for ${selectedPatient.name}.`}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {selectedInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="rounded-[12px] border border-[#e5e7eb] bg-white p-3.5 transition-colors hover:border-[#0c0a08]/30"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[13px] text-[#0c0a08] tabular-nums">
                                    {inv.invoiceNo}
                                  </span>
                                  <Badge variant={statusBadgeVariant(inv.status)}>{inv.status}</Badge>
                                </div>
                                <p className="text-[12px] text-[#6d6c6b] tabular-nums">
                                  {inv.createdAt
                                    ? new Date(inv.createdAt).toLocaleDateString('en-IN', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      })
                                    : '—'}
                                  {inv.paymentMethod ? ` · ${inv.paymentMethod}` : ''}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-[16px] text-[#0c0a08] tabular-nums">
                                ₹{inv.total.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <div className="mt-3 flex items-center gap-2 border-t border-[#e5e7eb] pt-2.5">
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(inv)}
                                className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-[6px] bg-[#f4f2f0] px-3 text-[12px] font-normal text-[#0c0a08] transition-colors hover:bg-[#e4f222] cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" strokeWidth={1.6} />
                                Preview Receipt
                              </button>
                              <a
                                href={`/api/billing/${inv.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-[6px] border border-[#e5e7eb] bg-white px-3 text-[12px] font-normal text-[#0c0a08] transition-colors hover:border-[#0c0a08]/40"
                              >
                                <FileDown className="h-3.5 w-3.5" strokeWidth={1.6} />
                                PDF
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </SheetContent>
        </Sheet>

        {/* Register / Update Patient Sheet */}
        <Sheet open={openNew} onOpenChange={setOpenNew}>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Register or Update Patient</SheetTitle>
              <SheetDescription>Enter 10-digit mobile to auto-recall existing patient records.</SheetDescription>
            </SheetHeader>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                savePatient.mutate();
              }}
            >
              <PhoneInput autoFocus value={phone} onChange={setPhone} onPatientFound={handleFound} />
              <Input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input type="number" inputMode="numeric" min={0} max={120} placeholder="Age (optional)" value={age} onChange={(e) => setAge(e.target.value)} />
              <Input placeholder="Known Allergies (optional)" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
              {formError && (
                <p role="alert" className="rounded-[8px] bg-[#f26052]/10 px-3 py-2 text-[13px] font-medium text-[var(--color-vermillion)]">
                  {formError}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={savePatient.isPending || !isValidPhone10(phone)}>
                {savePatient.isPending ? 'Saving…' : 'Save Patient Record'}
              </Button>
            </form>
          </SheetContent>
        </Sheet>
      </div>
    </AppShell>
  );
}
