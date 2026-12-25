'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Loader2,
  MessageCircle,
  PauseCircle,
  Play,
  RotateCcw,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PhoneInput, type LookedUpPatient, type PatientFoundMeta } from '@/components/ui/phone-input';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_SHIFT_TIMINGS, formatBookedAt, hasReportsPlan, isValidPaymentRef, isValidPhone10, normalizeDoctorStatusOptions, padToken, type DoctorStatusOption, type ShiftTimingsMap } from '@/lib/domain';
import { fetchJson } from '@/lib/fetch-json';
import { useBookingQueue } from '@/lib/use-booking-queue';
import { usePermissions } from '@/lib/use-permissions';
import { useQueueStream } from '@/lib/use-queue-stream';
import { useAutoShift } from '@/lib/use-auto-shift';
import { useDoctorState } from '@/lib/use-doctor-state';
import { reminderContextFor, reminderMessage, waActionForToken, waMeUrl, welcomeMessage } from '@/lib/whatsapp-messages';

interface QueueResponse {
  clinic: {
    slug: string;
    name: string;
    countryCode: string;
    timezone?: string;
    dailyTokenCap: number;
    opdHours: string;
    shiftTimings?: ShiftTimingsMap;
    doctorStatusOptions?: DoctorStatusOption[];
  };
  dateKey: string;
  shift: string;
  avgMins: number;
  currentUserId?: string;
  currentUserRole?: string;
  doctors: Array<{
    id: string;
    userId?: string | null;
    name: string;
    specialty: string;
    consultationFee: number;
    doctorState: string;
  }>;
  tokens: Array<{
    id: string;
    tokenNumber: number;
    status: 'WAITING' | 'SERVING' | 'DONE' | 'SKIPPED' | 'CANCELLED';
    source: string;
    createdAt?: string;
    doctorId: string;
    patient: { id: string; mrn: string; name: string; phone: string; age?: number | null; gender?: string; isRevisit?: boolean };
    invoice?: {
      // Basic plan: status/method only (no invoice id/number/total leak).
      id?: string;
      invoiceNo?: string;
      status: string;
      paymentMethod: string | null;
      total?: number;
    } | null;
  }>;
}

interface LastIssuedInfo {
  tokenId: string;
  tokenNumber: number;
  patientName: string;
  invoiceId?: string | null;
  invoiceNo?: string | null;
  whatsappUrl: string;
  reminderWhatsappUrl: string;
  autoSent: boolean;
}

export default function ReceptionDeskPage() {
  const qc = useQueryClient();
  const [doctorId, setDoctorId] = useState('');
  const { can, isDoctor, isDoctorRole, data: meData } = usePermissions();
  const { shift, setShift } = useAutoShift(meData?.clinic?.shiftTimings, meData?.clinic?.timezone);
  const [queueFilter, setQueueFilter] = useState<'ACTIVE' | 'ON_HOLD' | 'DONE'>('ACTIVE');
  const [timingsOpen, setTimingsOpen] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(false);

  const [patientName, setPatientName] = useState('');
  const [pickedPatientName, setPickedPatientName] = useState<string | null>(null);
  const [pickerResetKey, setPickerResetKey] = useState(0);
  const [patientPhone, setPatientPhone] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [allergies, setAllergies] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'UNPAID'>('UNPAID');
  const [paymentRef, setPaymentRef] = useState('');
  const [markPaidPick, setMarkPaidPick] = useState<{ tokenId: string; method: 'UPI' | 'CARD' } | null>(null);
  const [markPaidRef, setMarkPaidRef] = useState('');
  const [discount, setDiscount] = useState('0');

  const [lastIssued, setLastIssued] = useState<LastIssuedInfo | null>(null);
  const [pickRequired, setPickRequired] = useState(false);
  // Welcome-sent token ids for today (hidden recovery state): list shows
  // welcome-send only when the welcome never opened, Reminder after sent.
  const [waSentIds, setWaSentIds] = useState<Set<string>>(new Set());
  // One pending WhatsApp window per booking job: rapid bookings never
  // close/steal each other's welcome window.
  const pendingWaRef = useRef(new Map<string, Window | null>());
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const patientNameRef = useRef('');
  const pickedPatientNameRef = useRef<string | null>(null);
  useEffect(() => { patientNameRef.current = patientName; }, [patientName]);
  useEffect(() => { pickedPatientNameRef.current = pickedPatientName; }, [pickedPatientName]);
  const [formError, setFormError] = useState<string>('');
  const [shiftDraft, setShiftDraft] = useState<ShiftTimingsMap>(DEFAULT_SHIFT_TIMINGS);

  useQueueStream({ queryKey: ['queue'] });
  const doctorStateTap = useDoctorState(shift, 'desk');

  const { data, isLoading, isError, error, refetch } = useQuery<QueueResponse>({
    queryKey: ['queue', shift],
    queryFn: () => fetchJson<QueueResponse>(`/api/queue?shift=${shift}`, { cache: 'no-store' }),
    refetchInterval: 4000,
  });

  useEffect(()=>{ if(lastIssued && data && !data.tokens.some(t=>t.id===lastIssued.tokenId && (t.status==='WAITING'||t.status==='SERVING'||t.status==='SKIPPED'))) setLastIssued(null); },[data,lastIssued]);

  const waSentKey = data?.clinic?.slug && data?.dateKey ? `qfc-wa-sent:${data.clinic.slug}:${data.dateKey}` : null;
  useEffect(() => {
    if (!waSentKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(waSentKey) ?? '[]') as string[];
      setWaSentIds(new Set(saved));
    } catch { setWaSentIds(new Set()); }
  }, [waSentKey]);
  const markWaSent = (tokenId: string) => {
    setWaSentIds((prev) => {
      const next = new Set(prev).add(tokenId);
      if (waSentKey) { try { localStorage.setItem(waSentKey, JSON.stringify([...next])); } catch {} }
      return next;
    });
  };
  useEffect(() => {
    if (!timingsOpen && data?.clinic?.shiftTimings) {
      setShiftDraft(data.clinic.shiftTimings);
    }
  }, [data?.clinic?.shiftTimings, timingsOpen]);

  const showBilling = hasReportsPlan(meData?.clinic?.plan);
  const canCreateQueue = can('OPD_QUEUE', 'canCreate');
  const canUpdateQueue = can('OPD_QUEUE', 'canUpdate');
  // Shift timings: gate on the doctor role the settings API accepts
  // (DOCTOR via requireDoctor).
  const canUpdateTimings = isDoctorRole && can('SETTINGS', 'canUpdate');

  const matchedDoctor = data?.currentUserId
    ? data.doctors.find((d) => d.userId === data.currentUserId)
    : undefined;
  const canSwitchDoctor = (data?.doctors.length ?? 0) > 1 && (!matchedDoctor || !isDoctor);
  const activeDocId = (!canSwitchDoctor && matchedDoctor ? matchedDoctor.id : doctorId) || matchedDoctor?.id || data?.doctors[0]?.id || '';
  const activeDoc = data?.doctors.find((d) => d.id === activeDocId);
  // Status buttons come from this clinic's Super Admin options (labels +
  // on/off, e.g. Ward off). A now-disabled current status stays visible
  // (active, not tappable) so reception can see it and switch away.
  const docStates = normalizeDoctorStatusOptions(data?.clinic?.doctorStatusOptions).filter(
    (o) => o.enabled || o.value === (activeDoc ? doctorStateTap.stateFor(activeDoc) : undefined)
  );
  const canManageActiveDoc = canUpdateQueue && (!isDoctor || !matchedDoctor || matchedDoctor.id === activeDocId);
  const docTokens = (data?.tokens ?? []).filter((t) => t.doctorId === activeDocId);
  const serving = docTokens.find((t) => t.status === 'SERVING');
  const waiting = docTokens.filter((t) => t.status === 'WAITING');
  const onHold = docTokens.filter((t) => t.status === 'SKIPPED');
  const visibleTokens =
    queueFilter === 'ACTIVE'
      ? docTokens.filter((t) => t.status === 'SERVING' || t.status === 'WAITING' || t.status === 'SKIPPED')
      : queueFilter === 'ON_HOLD'
      ? onHold
      : docTokens.filter((t) => t.status === 'DONE').slice(-20).reverse();

  const bookingQueue = useBookingQueue({
    onSuccess: (res, job) => {
      const waUrl = res.whatsapp?.whatsappUrl ?? '';
      const autoSent = Boolean(res.whatsapp?.autoSent);
      const win = pendingWaRef.current.get(job.id);
      pendingWaRef.current.delete(job.id);
      if (autoSent) {
        if (win && !win.closed) win.close();
        markWaSent(res.token.id);
      } else if (waUrl && win && !win.closed) {
        win.location.href = waUrl;
        markWaSent(res.token.id);
      }
      // No window (popup blocked / retry / other device): welcome stays
      // unsent, so the patient list offers welcome-send recovery.
      setLastIssued({
        tokenId: res.token.id,
        tokenNumber: res.token.tokenNumber,
        patientName: res.token.patient.name,
        invoiceId: res.invoice?.id ?? null,
        invoiceNo: res.invoice?.invoiceNo ?? null,
        whatsappUrl: waUrl,
        reminderWhatsappUrl: res.whatsapp?.reminderWhatsappUrl ?? '',
        autoSent,
      });
      // Immediately append issued token into cache so UI updates without waiting for full refetch
      qc.setQueryData<QueueResponse>(['queue', job.payload.shift], (old) => {
        if (!old) return old;
        if (old.tokens.some((t) => t.id === res.token.id)) return old;
        return {
          ...old,
          tokens: [
            ...old.tokens,
            {
              ...res.token,
              invoice: res.invoice ?? null,
            },
          ],
        };
      });
      toast.success(`Token #${padToken(res.token.tokenNumber)} issued for ${res.token.patient.name}`);
    },
    onError: (err, job) => {
      pendingWaRef.current.get(job.id)?.close();
      pendingWaRef.current.delete(job.id);
      toast.error(`${job.payload.patientName}: ${err.message}`);
    },
    onDrain: () => {
      void qc.invalidateQueries({ queryKey: ['queue'] });
    },
  });

  const activePendingJobs = bookingQueue.jobs.filter(
    (j) => (j.status === 'queued' || j.status === 'processing') && j.payload.doctorId === activeDocId && j.payload.shift === shift
  );

  const handleEnqueueBooking = (e: React.FormEvent, sendWhatsApp = false) => {
    e.preventDefault();
    setFormError('');
    if (!activeDocId) {
      setFormError('Select a doctor before issuing a token.');
      return;
    }
    if (!isValidPhone10(patientPhone)) {
      // Visible form error under the Send button, not just the inline
      // phone-field hint (easy to miss after tapping Send).
      setFormError(
        patientPhone
          ? 'Please enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).'
          : 'Enter the patient mobile number.'
      );
      return;
    }
    if (pickRequired) {
      setFormError('Family on this number: pick who this token is for, or tap New person.');
      return;
    }
    if (patientName.trim().length < 2) {
      setFormError('Patient name must be at least 2 characters.');
      return;
    }
    const parsedAge = age ? Number(age) : null;
    if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120)) {
      setFormError('Age must be a whole number between 0 and 120.');
      return;
    }
    const cleanRef =
      paymentStatus === 'PAID' && (paymentMethod === 'UPI' || paymentMethod === 'CARD')
        ? paymentRef.trim()
        : '';
    if (cleanRef && (paymentMethod === 'UPI' || paymentMethod === 'CARD') && !isValidPaymentRef(paymentMethod, cleanRef)) {
      setFormError('Enter a valid UTR / payment reference, or leave it blank.');
      return;
    }
    const parsedDiscount = Number(discount) || 0;
    if (parsedDiscount < 0) {
      setFormError('Discount cannot be negative.');
      return;
    }

    const waWin = sendWhatsApp ? window.open('about:blank', '_blank') : null;
    if (waWin) waWin.opener = null;
    const jobId = bookingQueue.enqueue({
      doctorId: activeDocId,
      patientName: patientName.trim(),
      patientPhone,
      gender,
      age: parsedAge,
      bloodGroup,
      allergies,
      notes,
      shift,
      paymentMethod,
      paymentStatus,
      paymentRef: cleanRef,
      discount: parsedDiscount,
    });
    if (sendWhatsApp) pendingWaRef.current.set(jobId, waWin);

    // Clear immediately so receptionist can keep adding patients without waiting
    setPatientName('');
    setPickedPatientName(null);
    setPickRequired(false);
    setPatientPhone('');
    setGender('');
    setAge('');
    setBloodGroup('');
    setAllergies('');
    setNotes('');
    setPaymentMethod(null);
    setPaymentStatus('UNPAID');
    setPaymentRef('');
    setDiscount('0');
    setShowMoreFields(false);
    // Zero-click flow: cursor jumps straight back to mobile number for the next patient
    requestAnimationFrame(() => phoneInputRef.current?.focus());
  };

  const actionMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/queue', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, console: 'desk' }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not update queue');
      }
      return res.json();
    },
    onSuccess: (res, payload) => {
      if (payload.action === 'MARK_PAID') {
        toast.success('Marked as paid');
        setMarkPaidPick(null);
        setMarkPaidRef('');
      } else if (payload.action === 'UNDO_PAID') {
        toast.success('Payment undone — now unpaid');
      } else if (payload.action === 'HOLD_AND_CALL_NEXT') {
        if (res?.serving) {
          toast.success(`Previous placed On Hold · Now serving #${padToken(res.serving.tokenNumber)}`);
        } else {
          toast.info('Current patient placed On Hold · No waiting patients left');
        }
      } else if (payload.action === 'CALL_SPECIFIC' && res?.serving) {
        const held = Number(res.heldCount ?? 0);
        toast.success(
          held > 0
            ? `Called #${padToken(res.serving.tokenNumber)} · ${held} preceding placed On Hold`
            : `Now serving #${padToken(res.serving.tokenNumber)}`
        );
      }
      qc.setQueryData<QueueResponse>(['queue', shift], (old) => {
        if (!old) return old;
        if (payload.action === 'DOCTOR_STATE') {
          return {
            ...old,
            doctors: old.doctors.map((d) =>
              d.id === payload.doctorId ? { ...d, doctorState: String(payload.doctorState) } : d
            ),
          };
        }
        if (payload.action === 'MARK_PAID' || payload.action === 'UNDO_PAID') {
          return {
            ...old,
            tokens: old.tokens.map((t) =>
              t.id === payload.tokenId && t.invoice
                ? {
                    ...t,
                    invoice: {
                      ...t.invoice,
                      status: payload.action === 'MARK_PAID' ? 'PAID' : 'UNPAID',
                      paymentMethod:
                        payload.action === 'MARK_PAID' ? String(payload.paymentMethod ?? '') : null,
                    },
                  }
                : t
            ),
          };
        }
        if (payload.action === 'MARK_DONE' || payload.action === 'SKIP') {
          const nextStatus = payload.action === 'MARK_DONE' ? 'DONE' : 'SKIPPED';
          return {
            ...old,
            tokens: old.tokens.map((t) => (t.id === payload.tokenId ? { ...t, status: nextStatus } : t)),
          };
        }
        if (payload.action === 'RECALL') {
          return {
            ...old,
            tokens: old.tokens.map((t) => (t.id === payload.tokenId ? { ...t, status: 'WAITING' } : t)),
          };
        }
        if (payload.action === 'CALL_NEXT' || payload.action === 'DONE_AND_CALL_NEXT' || payload.action === 'HOLD_AND_CALL_NEXT') {
          const docId = payload.doctorId;
          const prevNextStatus = payload.action === 'DONE_AND_CALL_NEXT' ? 'DONE' : 'SKIPPED';
          let promoted = false;
          return {
            ...old,
            tokens: old.tokens.map((t) => {
              if (t.doctorId !== docId) return t;
              if (t.status === 'SERVING') return { ...t, status: prevNextStatus };
              if (!promoted && t.status === 'WAITING') {
                promoted = true;
                return { ...t, status: 'SERVING' };
              }
              return t;
            }),
          };
        }
        if (payload.action === 'CALL_SPECIFIC') {
          const target = old.tokens.find((t) => t.id === payload.tokenId);
          if (!target) return old;
          const holdPreceding = payload.holdPreceding !== false && target.status === 'WAITING';
          return {
            ...old,
            tokens: old.tokens.map((t) => {
              if (t.doctorId !== target.doctorId) return t;
              if (t.id === target.id) return { ...t, status: 'SERVING' };
              if (t.status === 'SERVING') return { ...t, status: 'SKIPPED' };
              if (holdPreceding && t.status === 'WAITING' && t.tokenNumber < target.tokenNumber) {
                return { ...t, status: 'SKIPPED' };
              }
              return t;
            }),
          };
        }
        return old;
      });
      return qc.invalidateQueries({ queryKey: ['queue'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const timingsMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'SHIFT_TIMINGS', shiftTimings: shiftDraft }),
      });
      if (!res.ok) { const b = await res.json().catch(() => null); throw new Error(typeof b?.error === 'string' ? b.error : 'Failed to update shift timings'); }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Shift timings saved');
      setTimingsOpen(false);
      return qc.refetchQueries({ queryKey: ['queue'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const mutateQueue = actionMutation.mutate;
  const actionPending = actionMutation.isPending;
  const servingId = serving?.id ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key.toLowerCase() === 'c' && activeDocId && canManageActiveDoc && !actionPending) {
        mutateQueue({ action: 'CALL_NEXT', doctorId: activeDocId, shift, expectedServingId: servingId });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDocId, shift, mutateQueue, canManageActiveDoc, actionPending, servingId]);

  const clearHealthFields = () => {
    setGender('');
    setAge('');
    setBloodGroup('');
    setAllergies('');
  };

  const handlePatientFound = (p: LookedUpPatient | null, meta?: PatientFoundMeta) => {
    const typed = patientNameRef.current.trim();
    const picked = pickedPatientNameRef.current;
    if (p) {
      // Name typed by hand wins over an automatic lookup fill: never clear
      // or overwrite it, and never attach the found person's health details
      // to a different typed name. An explicit family pick still fills.
      if (
        meta?.auto &&
        typed &&
        typed.toLowerCase() !== p.name.trim().toLowerCase() &&
        typed.toLowerCase() !== (picked ?? '').trim().toLowerCase()
      ) {
        setPickedPatientName(null);
        setPickRequired(false);
        clearHealthFields();
        setPickerResetKey((k) => k + 1);
        return;
      }
      // Picked family member: fill exactly their details, clear the rest.
      setPickedPatientName(p.name);
      setPickRequired(false);
      setPatientName(p.name);
      setGender(p.gender ?? '');
      setAge(p.age != null ? String(p.age) : '');
      setBloodGroup(p.bloodGroup ?? '');
      setAllergies(p.allergies ?? '');
      return;
    }
    // No pick / family not chosen yet / new person / phone changed /
    // lookup failed: never carry another person's health details, and
    // never clear a typed name — only a name that came from a pick clears.
    const typedIsPick = Boolean(
      picked && typed && typed.toLowerCase() === picked.trim().toLowerCase()
    );
    setPickedPatientName(null);
    setPickRequired(Boolean(meta?.needsPick));
    clearHealthFields();
    if (typedIsPick) setPatientName('');
  };

  const handlePatientNameChange = (name: string) => {
    setPatientName(name);
    // Name edited away from the picked member = different person:
    // drop their health details and the picker selection.
    if (pickedPatientName && name.trim().toLowerCase() !== pickedPatientName.trim().toLowerCase()) {
      setPickedPatientName(null);
      clearHealthFields();
      setPickerResetKey((k) => k + 1);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {isError && (
          <Card surface="white" className="flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/60">
            <div className="text-[13px] text-red-700">
              <span className="font-semibold">Unable to load live queue:</span>{' '}
              {error instanceof Error ? error.message : 'Please check your connection and try again.'}
            </div>
            <Button size="sm" variant="subtle" onClick={() => refetch()}>
              Retry
            </Button>
          </Card>
        )}
        {isLoading && !data ? (
          <div className="space-y-5" role="status" aria-label="Loading live OPD queue">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-48 rounded-[6px]" />
                <Skeleton className="h-9 w-40 rounded-[8px]" />
              </div>
              <Skeleton className="h-9 w-28 rounded-[12px]" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Skeleton className="h-10 w-40 rounded-[10px]" />
              <Skeleton className="h-10 w-72 rounded-[10px]" />
            </div>
            <Card surface="white" className="space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-6 w-36 rounded-[6px]" />
                <Skeleton className="h-8 w-36 rounded-[6px]" />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-12">
                <Skeleton className="h-11 sm:col-span-4 rounded-[10px]" />
                <Skeleton className="h-11 sm:col-span-4 rounded-[10px]" />
                <Skeleton className="h-11 sm:col-span-4 rounded-[10px]" />
              </div>
              <Skeleton className="h-10 w-full rounded-[10px]" />
            </Card>
            <Skeleton className="h-24 w-full rounded-[16px]" />
            <Card surface="white">
              <TableRowsSkeleton rows={5} cols={4} />
            </Card>
          </div>
        ) : (
        <>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-[#6d6c6b] tabular-nums">
              {data?.dateKey ?? 'Today'} · {shift} Shift · Avg {data?.avgMins ?? 10}m
              {data?.clinic?.opdHours ? ` · ${data.clinic.opdHours}` : ''}
            </p>
            <h1 className="text-[30px] font-normal tracking-[-0.015em] text-[#0c0a08]">
              Reception
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data?.clinic?.slug && (
              <Link
                href={`/track/${data.clinic.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[12px] border border-[#e5e7eb] bg-white px-3 text-[13px] font-medium text-[#0c0a08] hover:bg-[#f4f2f0]"
              >
                Patient Track
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {canUpdateTimings && (
              <Button size="sm" variant="subtle" onClick={() => setTimingsOpen(true)}>
                <Clock className="h-3.5 w-3.5" />
                Shift Timings
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-[10px] border border-black/[0.08] bg-white p-1">
            {(['Morning', 'Evening'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setShift(s)}
                className={`rounded-[7px] px-3 py-1 text-[13px] font-medium transition ${
                  shift === s ? 'bg-[#e4f222] text-[#0c0a08]' : 'text-[#3f3d3b] hover:text-[#0c0a08]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {canSwitchDoctor && (
            <select
              className="h-9 max-w-full min-w-0 rounded-[12px] border border-[#e5e7eb] bg-white px-3 text-[16px] font-medium md:text-[13px]"
              value={activeDocId}
              onChange={(e) => setDoctorId(e.target.value)}
            >
              {(data?.doctors ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · ₹{d.consultationFee}
                </option>
              ))}
            </select>
          )}

          {activeDoc && canManageActiveDoc && (
            <div className="flex max-w-full flex-wrap items-center gap-1 rounded-[10px] border border-black/[0.08] bg-white p-1">
              <span className="min-w-0 truncate px-2 text-[11px] font-medium text-[#6d6c6b]">{activeDoc.name}:</span>
              {docStates.map((st) => (
                <button
                  key={st.value}
                  disabled={!st.enabled}
                  aria-pressed={doctorStateTap.stateFor(activeDoc) === st.value}
                  title={st.enabled ? undefined : 'Disabled for this clinic'}
                  onClick={() => doctorStateTap.setDoctorState(activeDoc.id, st.value)}
                  className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    doctorStateTap.stateFor(activeDoc) === st.value
                      ? 'bg-[#0c0a08] text-white'
                      : 'text-[#3f3d3b] hover:bg-[#f4f2f0]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 1-Click Inline Walk-in + Cash/UPI Invoice Bar */}
        {canCreateQueue && (
        <Card surface="white" className="space-y-3.5 border-[#e5e7eb] bg-white text-[#0c0a08]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#f4f2f0] text-[#0c0a08]">
                <UserPlus className="h-4 w-4" strokeWidth={1.6} />
              </span>
              <span className="text-[14px] font-normal text-[#0c0a08]">New patient</span>
              <span className="rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] px-2 py-0.5 font-mono text-[11px] text-[#3f3d3b] tabular-nums">
                Fee: ₹{activeDoc?.consultationFee ?? 500}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowMoreFields((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] px-2.5 text-[12px] font-normal text-[#3f3d3b] transition-colors hover:border-[#0c0a08]/30 hover:text-[#0c0a08] cursor-pointer"
            >
              {showMoreFields ? <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.6} /> : <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.6} />}
              {showMoreFields ? 'Less details' : 'Age / Gender / Notes'}
            </button>
          </div>

          <form className="space-y-3" onSubmit={(e) => handleEnqueueBooking(e, true)}>
            <div className="grid gap-2.5 sm:grid-cols-12 items-start">
              <div className="sm:col-span-4">
                <PhoneInput
                  inputRef={phoneInputRef}
                  value={patientPhone}
                  onChange={(v) => { setPatientPhone(v); if (formError.includes('mobile number')) setFormError(''); }}
                  onPatientFound={handlePatientFound}
                  onLookupResult={({ count }) => {
                    // Zero-click flow: new patient number -> jump straight into Name field
                    if (count === 0 && !patientNameRef.current.trim()) {
                      nameInputRef.current?.focus();
                    }
                  }}
                  resetSelectionKey={pickerResetKey}
                  showValidationMessage={false}
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  ref={nameInputRef}
                  placeholder="Patient Name *"
                  value={patientName}
                  onChange={(e) => handlePatientNameChange(e.target.value)}
                  required
                />
              </div>
              <div className="sm:col-span-4 flex h-11 rounded-[10px] border border-[#e5e7eb] bg-[#f4f2f0] p-1">
                {([
                  { label: 'Unpaid', method: null },
                  { label: 'Cash', method: 'CASH' },
                  { label: 'UPI', method: 'UPI' },
                  { label: 'Card', method: 'CARD' },
                ] as const).map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    aria-pressed={paymentMethod === chip.method}
                    onClick={() => {
                      setPaymentMethod(chip.method);
                      setPaymentStatus(chip.method ? 'PAID' : 'UNPAID');
                      if (chip.method !== 'UPI' && chip.method !== 'CARD') setPaymentRef('');
                    }}
                    className={`flex-1 rounded-[7px] text-[12px] transition-colors cursor-pointer ${
                      paymentMethod === chip.method
                        ? 'border border-[#0c0a08]/20 bg-white font-medium text-[#0c0a08] shadow-[0_1px_2px_rgba(12,10,8,0.06)]'
                        : 'border border-transparent font-normal text-[#6d6c6b] hover:text-[#0c0a08]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
            {(paymentMethod === 'UPI' || paymentMethod === 'CARD') && (
              <Input
                placeholder="UTR / payment reference (optional)"
                aria-label="UTR / payment reference (optional)"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                maxLength={64}
              />
            )}
            <Button type="submit" className="w-full px-4 text-[14px] bg-[#e4f222] text-[#0c0a08] hover:bg-[#d8e61e]">
              <MessageCircle className="h-4 w-4" strokeWidth={1.6} />
              {`Send WhatsApp · ${paymentStatus === 'PAID' ? paymentMethod : 'Unpaid'} ₹${activeDoc?.consultationFee ?? 500}`}
            </Button>

            {showMoreFields && (
              <div className="grid gap-2 sm:grid-cols-5 pt-1 border-t border-black/[0.06]">
                <Input type="number" placeholder="Age" value={age} onChange={(e) => setAge(e.target.value)} />
                <div className="relative">
                  <select
                    aria-label="Gender"
                    className="h-11 w-full appearance-none rounded-[10px] border border-[#e5e7eb] bg-white pl-3 pr-9 text-[16px] font-normal text-[#0c0a08] transition-colors focus:border-[#0c0a08] md:text-[13px] cursor-pointer"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="">Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d6c6b]"
                    strokeWidth={1.6}
                  />
                </div>
                <Input placeholder="Blood Group" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} />
                <Input placeholder="Allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
                <Input placeholder="Visit Note" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            )}

            {formError && <p className="text-[12px] text-[#b64400]">{formError}</p>}

            {bookingQueue.jobs.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-black/[0.06] pt-2.5 text-[12px]">
                {bookingQueue.pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#e4f222]/20 px-2.5 py-1 font-medium text-[#0c0a08]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Syncing {bookingQueue.pendingCount} {bookingQueue.pendingCount === 1 ? 'patient' : 'patients'} in background — keep adding
                  </span>
                )}
                {bookingQueue.jobs
                  .filter((j) => j.status === 'failed')
                  .map((j) => (
                    <span
                      key={j.id}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-red-50 px-2.5 py-1 font-medium text-red-700 border border-red-200"
                    >
                      {j.payload.patientName}: {j.error}
                      {j.errorCode === 'DAILY_LIMIT_EXCEEDED' && (
                        <a href="/app/plan" className="rounded-[6px] bg-[#e4f222] px-2.5 py-0.5 font-normal text-[#0c0a08]">Upgrade</a>
                      )}
                      <button
                        type="button"
                        onClick={() => bookingQueue.retry(j.id)}
                        className="underline hover:text-red-900"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        aria-label="Dismiss failed booking"
                        onClick={() => bookingQueue.dismiss(j.id)}
                        className="text-red-500 hover:text-red-800"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
              </div>
            )}
          </form>
        </Card>
        )}

        {lastIssued && (
          <Card surface="white" className="border-l-4 border-l-[#0f766e] bg-[#f0fdf4]/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold text-[#0c0a08]">
                  Token #{padToken(lastIssued.tokenNumber)} issued for {lastIssued.patientName}
                  {showBilling && lastIssued.invoiceNo ? ` · Invoice ${lastIssued.invoiceNo}` : ''}
                </p>
                <p className="text-[12px] text-[#3f3d3b]">
                  {lastIssued.autoSent
                    ? 'WhatsApp welcome sent automatically.'
                    : 'Press send in WhatsApp. If it did not open, use Send WhatsApp in the patient list below.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {showBilling && lastIssued.invoiceId && (
                  <a
                    href={`/api/billing/${lastIssued.invoiceId}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-[12px] border border-[#e5e7eb] bg-white px-3 text-[12px] font-medium hover:bg-[#f4f2f0]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Invoice PDF
                  </a>
                )}
              </div>
            </div>
          </Card>
        )}

        <div className="grid gap-4 lg:grid-cols-12">
          <Card surface="white" className="lg:col-span-4 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#6d6c6b]">
                Inside now
              </span>
              <Badge variant={serving ? 'success' : 'neutral'}>
                {serving ? 'IN CONSULTATION' : 'IDLE'}
              </Badge>
            </div>
            {serving ? (
              <div>
                <div className="text-[76px] leading-none font-normal tracking-tight tabular-nums text-[#047857]">
                  #{padToken(serving.tokenNumber)}
                </div>
                <div className="text-[18px] font-semibold text-[#0c0a08]">{serving.patient.name}</div>
                <div className="text-[13px] text-[#6d6c6b]">
                  {serving.patient.mrn} · {serving.patient.phone}
                </div>
              </div>
            ) : (
              <div className="py-4 text-[14px] text-[#6d6c6b]">
                No patient inside. Click Call Next to start.
              </div>
            )}
            {canManageActiveDoc && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="flex-1"
                    disabled={!activeDocId || waiting.length === 0 || actionMutation.isPending}
                    onClick={() => actionMutation.mutate({ action: 'CALL_NEXT', doctorId: activeDocId, shift, expectedServingId: serving?.id ?? null })}
                  >
                    <Play className="h-4 w-4" />
                    {serving ? 'Call next (hold inside)' : 'Call next'}
                  </Button>
                  {serving && (
                    <Button
                      variant="subtle"
                      aria-label="Mark Done"
                      title="Mark Done"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ action: 'MARK_DONE', tokenId: serving.id })}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Done
                    </Button>
                  )}
                </div>
                {serving && waiting.length > 0 && (
                  <Button
                    variant="subtle"
                    size="sm"
                    className="w-full"
                    disabled={actionMutation.isPending}
                    onClick={() =>
                      actionMutation.mutate({ action: 'DONE_AND_CALL_NEXT', doctorId: activeDocId, shift, expectedServingId: serving?.id ?? null })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Done, call next
                  </Button>
                )}
                {serving && (
                  <Button
                    variant="subtle"
                    size="sm"
                    className="w-full text-amber-800 hover:bg-amber-50"
                    disabled={actionMutation.isPending}
                    onClick={() =>
                      actionMutation.mutate({ action: 'HOLD_AND_CALL_NEXT', doctorId: activeDocId, shift, expectedServingId: serving?.id ?? null })
                    }
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                    Not here? Hold, call next
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card surface="white" className="lg:col-span-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">
                {queueFilter === 'ACTIVE'
                  ? `Waiting (${waiting.length} waiting${onHold.length ? ` · ${onHold.length} on hold` : ''})`
                  : queueFilter === 'ON_HOLD'
                  ? `On Hold (${onHold.length})`
                  : 'Completed Today'}
              </h2>
              <div className="flex rounded-[8px] border border-black/[0.08] bg-[#f4f2f0] p-0.5 text-[12px]">
                <button
                  onClick={() => setQueueFilter('ACTIVE')}
                  className={`rounded-[6px] px-2.5 py-1 font-medium ${
                    queueFilter === 'ACTIVE' ? 'bg-white text-[#0c0a08] shadow-sm' : 'text-[#3f3d3b]'
                  }`}
                >
                  Active
                </button>
                <button
                  onClick={() => setQueueFilter('ON_HOLD')}
                  className={`rounded-[6px] px-2.5 py-1 font-medium ${
                    queueFilter === 'ON_HOLD' ? 'bg-white text-[#0c0a08] shadow-sm' : 'text-[#3f3d3b]'
                  }`}
                >
                  On Hold{onHold.length > 0 ? ` (${onHold.length})` : ''}
                </button>
                <button
                  onClick={() => setQueueFilter('DONE')}
                  className={`rounded-[6px] px-2.5 py-1 font-medium ${
                    queueFilter === 'DONE' ? 'bg-white text-[#0c0a08] shadow-sm' : 'text-[#3f3d3b]'
                  }`}
                >
                  Done
                </button>
              </div>
            </div>

            {visibleTokens.length === 0 && (queueFilter !== 'ACTIVE' || activePendingJobs.length === 0) ? (
              <EmptyState
                icon={Users}
                illustration="reception"
                title={
                  queueFilter === 'ACTIVE'
                    ? 'Queue is clear'
                    : queueFilter === 'ON_HOLD'
                    ? 'No patients on hold'
                    : 'No completed tokens yet'
                }
                description={
                  queueFilter === 'ON_HOLD'
                    ? 'Patients who have not arrived yet will appear here so you can call them once they arrive.'
                    : canCreateQueue
                    ? 'Enter phone and name above to issue a walk-in token in 1 click.'
                    : 'Waiting tokens issued by reception will appear here.'
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Token</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead className="hidden sm:table-cell">Status</TableHead>
                    <TableHead className="hidden sm:table-cell">Invoice</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleTokens.map((t) => {
                    const trackLink = `${(process.env.NEXT_PUBLIC_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '')}/track/${data?.clinic?.slug}?token=${t.tokenNumber}&dt=${data?.dateKey ?? ''}&shift=${shift}${t.doctorId ? `&doctorId=${t.doctorId}` : ''}`;
                    const waAction = waActionForToken(t.status, waSentIds.has(t.id));
                    const waParams = { clinicName: data?.clinic?.name ?? '', patientName: t.patient.name, tokenNumber: t.tokenNumber, trackLink };
                    const waMessage = waAction === 'welcome'
                      ? welcomeMessage(waParams)
                      : reminderMessage({ ...waParams, context: reminderContextFor(t.status, waiting[0]?.id === t.id), othersOnHold: onHold.length > 0 });
                    const waHref = waMeUrl(data?.clinic?.countryCode ?? '91', t.patient.phone, waMessage);
                    const waLabel = waAction === 'welcome' ? 'Send WhatsApp' : 'WhatsApp Reminder';
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="whitespace-nowrap font-mono font-semibold tabular-nums">
                          #{padToken(t.tokenNumber)}
                        </TableCell>
                        <TableCell className="min-w-[160px]">
                          <div className="font-medium leading-tight text-[#0c0a08]">{t.patient.name}</div>
                          <div className="mt-0.5 whitespace-nowrap font-mono text-[11px] text-[#6d6c6b] tabular-nums">
                            {t.patient.phone} · {t.source === 'QR' ? 'Online' : 'Desk'}
                          </div>
                          {t.patient.isRevisit && (
                            <span className="mt-1 inline-flex items-center rounded-[5px] bg-[#f4f2f0] px-1.5 py-0.5 text-[10px] font-medium text-[#0c0a08]">Revisit</span>
                          )}
                          {t.createdAt && <div className="mt-0.5 whitespace-nowrap text-[11px] leading-snug text-[#6d6c6b]">{formatBookedAt(t.createdAt, data?.clinic?.timezone)}</div>}
                          <div className="mt-1 sm:hidden"><Badge variant={t.status === 'SERVING' ? 'blue' : t.status === 'DONE' ? 'success' : t.status === 'SKIPPED' ? 'marigold' : 'neutral'}>{t.status === 'SKIPPED' ? 'ON HOLD' : t.status}</Badge></div>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap sm:table-cell">
                          <Badge
                            variant={
                              t.status === 'SERVING'
                                ? 'blue'
                                : t.status === 'DONE'
                                ? 'success'
                                : t.status === 'SKIPPED'
                                ? 'marigold'
                                : 'neutral'
                            }
                          >
                            {t.status === 'SKIPPED' ? 'ON HOLD' : t.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap sm:table-cell">
                          {t.invoice ? (
                            showBilling && t.invoice.id ? (
                              <a
                                href={`/api/billing/${t.invoice.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-[#0c0a08] hover:underline tabular-nums"
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0 text-[#6d6c6b]" />
                                ₹{t.invoice.total} ({t.invoice.status === 'PAID' ? t.invoice.paymentMethod ?? 'PAID' : t.invoice.status})
                              </a>
                            ) : (
                              <span className="whitespace-nowrap text-[12px] font-medium text-[#3f3d3b]">
                                {t.invoice.status === 'PAID'
                                  ? `Paid${t.invoice.paymentMethod ? ` · ${t.invoice.paymentMethod}` : ''}`
                                  : t.invoice.status === 'VOID'
                                    ? 'Void'
                                    : 'Unpaid'}
                              </span>
                            )
                          ) : (
                            <span className="text-[12px] text-[#6d6c6b]">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right align-middle">
                          <div className="ml-auto flex flex-col items-end gap-1.5">
                            {/* Row 1: Primary queue controls + WhatsApp (single crisp line on desktop) */}
                            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap">
                              {canManageActiveDoc && t.status === 'WAITING' && (
                                <>
                                  <Button
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-3 text-[12px]"
                                    variant="subtle"
                                    title="Call now (puts earlier waiting tokens On Hold)"
                                    disabled={actionMutation.isPending}
                                    onClick={() =>
                                      actionMutation.mutate({
                                        action: 'CALL_SPECIFIC',
                                        tokenId: t.id,
                                        holdPreceding: true,
                                      })
                                    }
                                  >
                                    <Play className="h-3 w-3" />
                                    Call
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-2.5 text-[12px]"
                                    variant="ghost"
                                    title="Put On Hold"
                                    disabled={actionMutation.isPending}
                                    onClick={() => actionMutation.mutate({ action: 'SKIP', tokenId: t.id })}
                                  >
                                    <PauseCircle className="h-3.5 w-3.5" /> Hold
                                  </Button>
                                </>
                              )}
                              {canManageActiveDoc && t.status === 'SKIPPED' && (
                                <>
                                  <Button
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-3 text-[12px]"
                                    variant="subtle"
                                    title="Call patient directly now"
                                    disabled={actionMutation.isPending}
                                    onClick={() =>
                                      actionMutation.mutate({
                                        action: 'CALL_SPECIFIC',
                                        tokenId: t.id,
                                        holdPreceding: false,
                                      })
                                    }
                                  >
                                    <Play className="h-3 w-3" />
                                    Call
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-2.5 text-[12px]"
                                    variant="ghost"
                                    title="Return to Waiting Queue"
                                    disabled={actionMutation.isPending}
                                    onClick={() => actionMutation.mutate({ action: 'RECALL', tokenId: t.id })}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Recall
                                  </Button>
                                </>
                              )}
                              {canManageActiveDoc && t.status === 'SERVING' && (
                                <Button
                                  size="sm"
                                  className="h-8 whitespace-nowrap px-3 text-[12px]"
                                  variant="subtle"
                                  disabled={actionMutation.isPending}
                                  onClick={() => actionMutation.mutate({ action: 'MARK_DONE', tokenId: t.id })}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Done
                                </Button>
                              )}
                              {waAction && (
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={waLabel}
                                  onClick={() => { if (waAction === 'welcome') markWaSent(t.id); }}
                                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[#16a34a] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#15803d]"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                                  {waLabel}
                                </a>
                              )}
                            </div>

                            {/* Row 2: Compact payment bar */}
                            {canManageActiveDoc && t.invoice && t.invoice.status !== 'VOID' && t.status !== 'CANCELLED' && (
                              t.invoice.status === 'PAID' ? (
                                <Button
                                  size="sm"
                                  className="h-7 whitespace-nowrap px-2 text-[11px] text-[#6d6c6b]"
                                  variant="ghost"
                                  disabled={actionMutation.isPending}
                                  onClick={() => actionMutation.mutate({ action: 'UNDO_PAID', tokenId: t.id })}
                                >
                                  Undo paid
                                </Button>
                              ) : markPaidPick?.tokenId === t.id ? (
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  <Input
                                    placeholder="UTR (optional)"
                                    aria-label="UTR / payment reference (optional)"
                                    value={markPaidRef}
                                    onChange={(e) => setMarkPaidRef(e.target.value)}
                                    maxLength={64}
                                    className="h-8 w-36 text-[12px]"
                                  />
                                  <Button
                                    size="sm"
                                    className="h-8 whitespace-nowrap px-2.5 text-[12px]"
                                    disabled={actionMutation.isPending}
                                    onClick={() => {
                                      const ref = markPaidRef.trim();
                                      if (ref && !isValidPaymentRef(markPaidPick.method, ref)) {
                                        toast.error('Enter a valid UTR / payment reference, or leave it blank.');
                                        return;
                                      }
                                      actionMutation.mutate({
                                        action: 'MARK_PAID',
                                        tokenId: t.id,
                                        paymentMethod: markPaidPick.method,
                                        paymentRef: ref,
                                      });
                                    }}
                                  >
                                    {actionMutation.isPending ? 'Saving…' : `Paid · ${markPaidPick.method}`}
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="h-8 px-2 text-[12px]"
                                    variant="ghost"
                                    disabled={actionMutation.isPending}
                                    onClick={() => { setMarkPaidPick(null); setMarkPaidRef(''); }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1 rounded-[7px] border border-[#e5e7eb] bg-[#f4f2f0] p-0.5">
                                  <span className="px-1.5 text-[11px] font-normal text-[#6d6c6b]">Paid:</span>
                                  {([
                                    { label: 'Cash', method: 'CASH' },
                                    { label: 'UPI', method: 'UPI' },
                                    { label: 'Card', method: 'CARD' },
                                  ] as const).map((chip) => (
                                    <button
                                      key={chip.method}
                                      type="button"
                                      disabled={actionMutation.isPending}
                                      onClick={() => {
                                        if (chip.method === 'CASH') {
                                          actionMutation.mutate({ action: 'MARK_PAID', tokenId: t.id, paymentMethod: 'CASH', paymentRef: '' });
                                        } else {
                                          setMarkPaidPick({ tokenId: t.id, method: chip.method });
                                          setMarkPaidRef('');
                                        }
                                      }}
                                      className="h-6 rounded-[5px] bg-white px-2 text-[11px] font-medium text-[#0c0a08] transition-colors hover:bg-[#e4f222] disabled:opacity-50 cursor-pointer"
                                    >
                                      {chip.label}
                                    </button>
                                  ))}
                                </div>
                              )
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {queueFilter === 'ACTIVE' &&
                    activePendingJobs.map((job) => (
                      <TableRow key={job.id} className="bg-[#e4f222]/[0.03] opacity-80">
                        <TableCell className="font-mono text-[12px] text-[#0c0a08]">
                          <span className="inline-flex items-center gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Queueing
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{job.payload.patientName}</div>
                          <div className="text-[11px] text-[#6d6c6b]">
                            {job.payload.patientPhone} · Desk
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral">SYNCING</Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-[12px] text-[#6d6c6b]">{job.payload.paymentStatus === 'PAID' ? job.payload.paymentMethod : 'Unpaid'}</span>
                        </TableCell>
                        <TableCell className="text-right text-[11px] text-[#6d6c6b]">Issuing…</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
        </>
        )}
      </div>

      <Dialog open={timingsOpen} onOpenChange={setTimingsOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md overflow-x-hidden p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Hospital OPD Shift Timings</DialogTitle>
            <DialogDescription>
              Adjust Morning &amp; Evening shift hours shown to patients on the tracking page.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {(['Morning', 'Evening'] as const).map((s) => (
              <div key={s} className="min-w-0 overflow-hidden rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[14px]">{s} Shift</span>
                  <label className="flex items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={shiftDraft[s].enabled}
                      onChange={(e) =>
                        setShiftDraft((prev) => ({
                          ...prev,
                          [s]: { ...prev[s], enabled: e.target.checked },
                        }))
                      }
                    />
                    Active
                  </label>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label className="text-[11px] text-[#3f3d3b] block mb-1">Start</label>
                    <Input
                      className="min-w-0 max-w-full px-2 text-[16px] md:text-[15px]"
                      type="time"
                      value={shiftDraft[s].start}
                      onChange={(e) =>
                        setShiftDraft((prev) => ({
                          ...prev,
                          [s]: { ...prev[s], start: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-[11px] text-[#3f3d3b] block mb-1">End</label>
                    <Input
                      className="min-w-0 max-w-full px-2 text-[16px] md:text-[15px]"
                      type="time"
                      value={shiftDraft[s].end}
                      onChange={(e) =>
                        setShiftDraft((prev) => ({
                          ...prev,
                          [s]: { ...prev[s], end: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="subtle" onClick={() => setTimingsOpen(false)}>
                Cancel
              </Button>
              <Button className="min-w-0 flex-1 whitespace-normal sm:flex-none" onClick={() => timingsMutation.mutate()} disabled={timingsMutation.isPending}>
                Save Shift Timings
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
