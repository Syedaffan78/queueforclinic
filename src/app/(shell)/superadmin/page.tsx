'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Copy,
  KeyRound,
  Mail,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { validateEmailSyntax } from '@/lib/email-validator';
import { redirectToLoginOn401 } from '@/lib/fetch-json';
import { clinicsNeedingRenewalAttention, renewalNotice } from '@/lib/renewal';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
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
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { TableRowsSkeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  capPhoneInput,
  isValidPhone10,
  MODULE_CATALOG,
  normalizeDoctorStatusOptions,
  type DoctorStatusOption,
} from '@/lib/domain';
import { cn } from '@/lib/utils';

const INDIA_CITIES =
  'Mumbai, Delhi, Bengaluru, Hyderabad, Ahmedabad, Chennai, Kolkata, Surat, Pune, Jaipur, Lucknow, Kanpur, Nagpur, Indore, Thane, Bhopal, Visakhapatnam, Pimpri-Chinchwad, Patna, Vadodara, Ghaziabad, Ludhiana, Agra, Nashik, Faridabad, Meerut, Rajkot, Kalyan-Dombivli, Vasai-Virar, Varanasi, Srinagar, Aurangabad, Dhanbad, Amritsar, Navi Mumbai, Allahabad, Ranchi, Howrah, Coimbatore, Jabalpur, Gwalior, Vijayawada, Jodhpur, Madurai, Raipur, Kota, Guwahati, Chandigarh, Solapur, Hubli-Dharwad, Mysuru, Tiruchirappalli, Bareilly, Aligarh, Tiruppur, Gurugram, Moradabad, Jalgaon, Bhubaneswar, Salem, Warangal, Guntur, Bhiwandi, Saharanpur, Gorakhpur, Bikaner, Amravati, Noida, Jamshedpur, Bhilai, Cuttack, Firozabad, Kochi, Nellore, Bhavnagar, Dehradun, Durgapur, Asansol, Rourkela, Nanded, Kolhapur, Ajmer, Akola, Gulbarga, Kalaburagi, Jamnagar, Ujjain, Loni, Siliguri, Jhansi, Ulhasnagar, Jammu, Sangli, Mangaluru, Erode, Belgaum, Ambattur, Tirunelveli, Malegaon, Gaya, Jalna, Udaipur, Maheshtala, Davanagere, Kozhikode, Kurnool, Rajamahendravaram, Bokaro, Ballari, Bidar, Raichur, Vijayapura, Shivamogga, Tumakuru, Hassan, Mandya, Udupi'.split(
    ', '
  );

const DEGREE_OPTIONS = [
  'MBBS',
  'MD',
  'MS',
  'BDS',
  'MDS',
  'BAMS',
  'BHMS',
  'BUMS',
  'General Physician',
  'General Medicine',
  'Pediatrics',
  'Dermatology',
  'Orthopedics',
  'Gynecology',
  'ENT',
  'Cardiology',
  'Dental',
  'Diabetology',
  'Neurology',
  'Psychiatry',
  'Ophthalmology',
  'Urology',
  'Nephrology',
  'Pulmonology',
  'Gastroenterology',
  'Oncology',
  'Radiology',
  'Anesthesiology',
  'Physiotherapy',
];

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: 'DOCTOR' | 'RECEPTIONIST';
  isActive: boolean;
  userPermissions: Array<{
    moduleKey: string;
    canRead: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  }>;
}

interface ClinicRow {
  id: string;
  slug: string;
  name: string;
  phone: string;
  address: string;
  tagline: string;
  logoUrl: string;
  brandColor: string;
  upiId: string;
  city?: string;
  paymentGatewayEnabled?: boolean;
  whatsappCloudApiEnabled?: boolean;
  doctorStatusOptions?: DoctorStatusOption[];
  plan: 'BASIC' | 'PRO' | 'ULTRA';
  status: 'ACTIVE' | 'SUSPENDED';
  renewsAt: string;
  graceDays?: number;
  modules: Array<{ moduleKey: string; enabled: boolean }>;
  doctors: Array<{
    id: string;
    name: string;
    specialty: string;
    consultationFee: number;
    doctorState: string;
  }>;
  users: StaffRow[];
  _count: {
    doctors: number;
    patients: number;
    queueTokens: number;
    users: number;
    invoices: number;
  };
}

interface QuickFormState {
  name: string;
  city: string;
  address: string;
  doctorName: string;
  doctorSpecialty: string;
  morningStart: string;
  morningEnd: string;
  eveningEnabled: boolean;
  eveningStart: string;
  eveningEnd: string;
  doctorFee: string;
  doctorEmail: string;
  clinicEmail: string;
  logoUrl: string;
  receptionistName: string;
  whatsappNumber: string;
  plan: 'BASIC' | 'PRO' | 'ULTRA';
}

const INITIAL_QUICK_FORM: QuickFormState = {
  name: '',
  city: '',
  address: '',
  doctorName: '',
  doctorSpecialty: 'General Physician',
  morningStart: '09:30',
  morningEnd: '13:00',
  eveningEnabled: true,
  eveningStart: '17:30',
  eveningEnd: '20:30',
  doctorFee: '500',
  doctorEmail: '',
  clinicEmail: '',
  logoUrl: '',
  receptionistName: '',
  whatsappNumber: '',
  plan: 'BASIC',
};

function readLogoFile(file: File, onDone: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    const raw = typeof reader.result === 'string' ? reader.result : '';
    if (!raw) return;
    const img = new window.Image();
    img.onload = () => {
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onDone(raw);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const outMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      onDone(canvas.toDataURL(outMime, 0.88));
    };
    img.onerror = () => onDone(raw);
    img.src = raw;
  };
  reader.readAsDataURL(file);
}

export default function SuperAdminPage() {
  const qc = useQueryClient();
  const [addHospitalOpen, setAddHospitalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [quick, setQuick] = useState<QuickFormState>(INITIAL_QUICK_FORM);
  const [copyMessage, setCopyMessage] = useState('');

  const [resetTarget, setResetTarget] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const [emailTarget, setEmailTarget] = useState<{
    id: string;
    name: string;
    email: string;
  } | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const [statusDraft, setStatusDraft] = useState<{
    clinicId: string;
    options: DoctorStatusOption[];
  } | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('add') === '1'
    ) {
      setAddHospitalOpen(true);
    }
  }, []);

  const quickMutation = useMutation({
    mutationFn: async () => {
      const { morningStart, morningEnd, eveningEnabled, eveningStart, eveningEnd, ...quickRest } =
        quick;
      const parsedFee = quick.doctorFee === '' ? 0 : Number(quick.doctorFee);
      const payload = JSON.stringify({
        ...quickRest,
        doctorFee: parsedFee,
        shiftTimings: {
          Morning: { start: morningStart, end: morningEnd, enabled: true },
          Evening: { start: eveningStart, end: eveningEnd, enabled: eveningEnabled },
        },
      });
      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/api/superadmin/clinics', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            signal: AbortSignal.timeout(45000),
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(
              typeof body?.error === 'string' ? body.error : 'Could not create clinic'
            );
          }
          return body;
        } catch (err) {
          lastErr = err as Error;
          const retryable =
            err instanceof TypeError ||
            (err as Error)?.name === 'TimeoutError' ||
            (err as Error)?.name === 'AbortError';
          if (!retryable || attempt === 1) break;
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
      throw new Error(
        lastErr instanceof TypeError || lastErr?.name === 'TimeoutError'
          ? 'Connection slow — clinic not created, try again'
          : lastErr?.message || 'Could not create clinic'
      );
    },
    onSuccess: (body) => {
      setCopyMessage(body.copyMessage || '');
      setQuick(INITIAL_QUICK_FORM);
      setFormError('');
      qc.invalidateQueries({ queryKey: ['superadmin-clinics'] });
      toast.success('Clinic created — copy the message below');
    },
    onError: (err: Error) => {
      setFormError(err.message);
      toast.error(err.message);
    },
  });

  const { data, isLoading, error } = useQuery<{ clinics: ClinicRow[] }>({
    queryKey: ['superadmin-clinics'],
    queryFn: async () => {
      const res = await fetch('/api/superadmin/clinics');
      if (!res.ok) {
        redirectToLoginOn401(res.status);
        throw new Error('Super Admin access required');
      }
      return res.json();
    },
  });

  const clinics = data?.clinics ?? [];
  const activeCount = clinics.filter((c) => c.status === 'ACTIVE').length;
  const selected = clinics.find((c) => c.id === selectedId) ?? null;
  useEffect(() => {
    setStatusDraft(null);
  }, [selectedId]);
  const renewalAttention = clinicsNeedingRenewalAttention(clinics);

  const deleteMutation = useMutation({
    mutationFn: async (clinicId: string) => {
      const res = await fetch(
        `/api/superadmin/clinics?clinicId=${encodeURIComponent(clinicId)}`,
        { method: 'DELETE' }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body?.error === 'string' ? body.error : 'Could not delete hospital'
        );
      }
      return body;
    },
    onSuccess: (_body, clinicId) => {
      const name = deleteTarget?.id === clinicId ? deleteTarget.name : 'Hospital';
      setDeleteTarget(null);
      setDeleteError('');
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: ['superadmin-clinics'] });
      toast.success(`${name} deleted`);
    },
    onError: (err: Error) => {
      setDeleteError(err.message);
      toast.error(err.message);
    },
  });

  const patchMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/superadmin/clinics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin-clinics'] }),
    onError: () => toast.error('Could not save. Please try again.'),
  });

  const statusOptions = selected
    ? statusDraft?.clinicId === selected.id
      ? statusDraft.options
      : normalizeDoctorStatusOptions(selected.doctorStatusOptions)
    : [];

  const updateStatusOption = (
    value: DoctorStatusOption['value'],
    patch: Partial<DoctorStatusOption>
  ) => {
    if (!selected) return;
    setStatusDraft({
      clinicId: selected.id,
      options: statusOptions.map((o) => (o.value === value ? { ...o, ...patch } : o)),
    });
  };

  const phoneDigits = quick.whatsappNumber;
  const phoneComplete = phoneDigits.length === 10 && isValidPhone10(phoneDigits);
  const phoneInvalid = phoneDigits.length === 10 && !phoneComplete;
  const feeInvalid =
    quick.doctorFee !== '' &&
    (!Number.isInteger(Number(quick.doctorFee)) ||
      Number(quick.doctorFee) < 0 ||
      Number(quick.doctorFee) > 50000);

  const requiredChecks = [
    quick.name.trim().length >= 2,
    quick.doctorName.trim().length >= 2,
    quick.doctorEmail.includes('@'),
    quick.clinicEmail.includes('@'),
    quick.receptionistName.trim().length >= 2,
    phoneComplete,
  ];
  const requiredDone = requiredChecks.filter(Boolean).length;
  const requiredPct = Math.round((requiredDone / requiredChecks.length) * 100);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (quick.name.trim().length < 2) {
      setFormError('Clinic name must be at least 2 characters.');
      return;
    }
    if (quick.doctorName.trim().length < 2) {
      setFormError('Doctor name must be at least 2 characters.');
      return;
    }
    if (quick.receptionistName.trim().length < 2) {
      setFormError('Receptionist name must be at least 2 characters.');
      return;
    }
    if (feeInvalid) {
      setFormError('Consultation fee must be a whole number between ₹0 and ₹50,000.');
      return;
    }
    if (phoneDigits.length > 0 && !isValidPhone10(phoneDigits)) {
      const msg = 'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).';
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (phoneDigits.length === 0) {
      setFormError('Reception mobile number is required (10 digits starting 6, 7, 8 or 9).');
      return;
    }
    quickMutation.mutate();
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Clean single header — one primary CTA, no duplicated sidebar links */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-normal leading-[1.08] tracking-[-0.02em] text-[#0c0a08]">
              Hospitals
            </h1>
            <p className="mt-1 text-[14px] text-[#6d6c6b]">
              Clinics, branding, staff logins, and module access
            </p>
          </div>
          <Button
            size="default"
            onClick={() => {
              setCopyMessage('');
              setFormError('');
              setAddHospitalOpen(true);
            }}
          >
            <AnimatedIcon icon={Plus} className="h-4 w-4" motion="hover-rotate" />
            Add Hospital
          </Button>
        </div>

        {/* Calm KPI summary strip */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#6d6c6b]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />
              Total hospitals
            </div>
            <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
              {isLoading ? '—' : clinics.length}
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#6d6c6b]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16ca2e]" />
              Active
            </div>
            <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
              {isLoading ? '—' : activeCount}
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-[13px] font-medium text-[#6d6c6b]">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  renewalAttention.length > 0 ? 'bg-[#ffa64d]' : 'bg-[#6d6c6b]'
                )}
              />
              Needs renewal
            </div>
            <div className="mt-3 font-mono text-[28px] font-normal leading-none text-[#0c0a08] tabular-nums">
              {isLoading ? '—' : renewalAttention.length}
            </div>
          </Card>
        </div>

        {/* Renewal attention callout */}
        {renewalAttention.length > 0 && (
          <Card className="space-y-3 border-[#ffa64d]/40 bg-[#ffa64d]/8 p-5">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0c0a08]">
                Renewals needing attention ({renewalAttention.length})
              </h2>
              <p className="mt-0.5 text-[13px] text-[#6d6c6b]">
                Plans ending within 7 days, in grace period, or expired. Select a clinic to extend.
              </p>
            </div>
            <div className="space-y-2">
              {renewalAttention.map(({ clinic: c, notice }) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#e5e7eb] bg-white px-4 py-2.5 text-left transition-colors hover:border-[#ffa64d] cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium text-[#0c0a08]">
                      {c.name}
                    </span>
                    <span className="block text-[12px] text-[#6d6c6b] tabular-nums">
                      {c.plan} · renews {new Date(c.renewsAt).toLocaleDateString()}
                    </span>
                  </span>
                  <Badge variant={notice.state === 'expired' ? 'ember' : 'marigold'} dot>
                    {notice.badgeLabel}
                  </Badge>
                </button>
              ))}
            </div>
          </Card>
        )}

        {/* Hospitals Table */}
        <Card className="p-0 overflow-hidden">
          {isLoading ? (
            <div className="p-6">
              <TableRowsSkeleton rows={5} cols={6} />
            </div>
          ) : error ? (
            <div className="px-6 py-12 text-center text-[14px] font-medium text-[#c93426]">
              Super Admin login required.
            </div>
          ) : clinics.length === 0 ? (
            <div className="p-6">
              <EmptyState
                mood="calm"
                title="No hospitals yet"
                description="Add your first clinic to create doctor and reception logins with a patient track link."
                actionLabel="Add Hospital"
                onAction={() => setAddHospitalOpen(true)}
              />
            </div>
          ) : (
            <div className="px-5 py-2 sm:px-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hospital</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Staff</TableHead>
                    <TableHead>Modules</TableHead>
                    <TableHead className="text-right">Renews</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {clinics.map((c) => {
                    const enabledCount = c.modules.filter((m) => m.enabled).length;
                    const notice = renewalNotice(c);
                    return (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedId(c.id)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {c.logoUrl ? (
                              <img
                                src={c.logoUrl}
                                alt={c.name}
                                className="h-9 w-9 shrink-0 rounded-[8px] border border-[#e5e7eb] bg-white object-contain p-0.5"
                              />
                            ) : (
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-white"
                                style={{ backgroundColor: c.brandColor || '#1a1919' }}
                              >
                                <Building2 className="h-4 w-4" strokeWidth={1.6} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[#0c0a08]">{c.name}</div>
                              <div className="truncate font-mono text-[12px] text-[#6d6c6b]">
                                /track/{c.slug}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="blue">{c.plan}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={c.status === 'ACTIVE' ? 'success' : 'ember'} dot>
                            {c.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-[13px] text-[#3f3d3b] tabular-nums">
                          {c._count.doctors} Dr ·{' '}
                          {c.users.filter((u) => u.role === 'RECEPTIONIST').length} Rec
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-[#3f3d3b] tabular-nums">
                          {enabledCount}/{MODULE_CATALOG.length}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-[#6d6c6b]">
                          <div className="font-mono text-[13px]">
                            {new Date(c.renewsAt).toLocaleDateString()}
                          </div>
                          {notice && (
                            <Badge
                              variant={notice.state === 'expired' ? 'ember' : 'marigold'}
                              className="mt-1 text-[11px]"
                            >
                              {notice.badgeLabel}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      {/* Single Add Hospital Modal Dialog */}
      <Dialog
        open={addHospitalOpen}
        onOpenChange={(open) => {
          if (!quickMutation.isPending) {
            setAddHospitalOpen(open);
            if (!open) setFormError('');
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle>Add Hospital</DialogTitle>
            <DialogDescription>
              Creates separate Doctor and Reception logins, sends password emails, and generates a
              patient track link. Basic and Pro use WhatsApp links with pay-at-clinic.
            </DialogDescription>
          </DialogHeader>

          {copyMessage ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-[12px] border border-[#16ca2e]/25 bg-[#16ca2e]/8 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0e6b1b]" strokeWidth={1.75} />
                <div className="space-y-0.5">
                  <div className="text-[14px] font-semibold text-[#0e6b1b]">
                    Clinic created and ready
                  </div>
                  <p className="text-[13px] text-[#127a21]">
                    Next: copy the message below and share it with the doctor along with their patient track link.
                  </p>
                </div>
              </div>
              <textarea
                readOnly
                value={copyMessage}
                rows={10}
                className="w-full rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] p-3.5 font-mono text-[12px] text-[#0c0a08] focus-visible:outline-2 focus-visible:outline-[#0c0a08]"
                aria-label="Message to send doctor"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="subtle"
                  onClick={() => {
                    setCopyMessage('');
                    setAddHospitalOpen(false);
                  }}
                >
                  Done
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(copyMessage);
                    toast.success('Copied to clipboard');
                  }}
                >
                  <Copy className="h-4 w-4" strokeWidth={1.6} />
                  Copy message
                </Button>
              </div>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={handleQuickSubmit} noValidate>
              {/* Zeigarnik Effect: live required-field completion bar */}
              <div className="space-y-1.5 rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[12px] font-medium">
                  <span className="text-[#3f3d3b]">Setup progress</span>
                  <span className="font-mono text-[#0c0a08] tabular-nums">
                    {requiredDone}/{requiredChecks.length} required fields
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
                  <div
                    className="h-full rounded-full bg-[#e4f222] transition-[width] duration-200 ease-out"
                    style={{ width: `${requiredPct}%` }}
                  />
                </div>
              </div>

              {/* Clinic section */}
              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold text-[#0c0a08]">Clinic details</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Clinic name *
                    </label>
                    <Input
                      placeholder="City Care Clinic"
                      value={quick.name}
                      onChange={(e) => setQuick({ ...quick, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      City
                    </label>
                    <Input
                      placeholder="Bengaluru"
                      list="india-cities"
                      value={quick.city}
                      onChange={(e) => setQuick({ ...quick, city: e.target.value })}
                    />
                    <datalist id="india-cities">
                      {INDIA_CITIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Address
                    </label>
                    <Input
                      placeholder="14 MG Road, Near Metro Station"
                      value={quick.address}
                      onChange={(e) => setQuick({ ...quick, address: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Doctor & timings */}
              <div className="space-y-3 border-t border-[#e5e7eb] pt-4">
                <h3 className="text-[13px] font-semibold text-[#0c0a08]">Doctor and schedule</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Doctor name *
                    </label>
                    <Input
                      placeholder="Dr. Aarav Sharma"
                      value={quick.doctorName}
                      onChange={(e) => setQuick({ ...quick, doctorName: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Specialty / degree
                    </label>
                    <Input
                      placeholder="General Physician"
                      list="degree-options"
                      value={quick.doctorSpecialty}
                      onChange={(e) => setQuick({ ...quick, doctorSpecialty: e.target.value })}
                    />
                    <datalist id="degree-options">
                      {DEGREE_OPTIONS.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Consultation fee (₹)
                    </label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="500"
                      value={quick.doctorFee}
                      aria-invalid={feeInvalid || undefined}
                      onChange={(e) =>
                        setQuick({
                          ...quick,
                          doctorFee: e.target.value.replace(/\D/g, '').slice(0, 5),
                        })
                      }
                      className="font-mono tabular-nums"
                    />
                    {feeInvalid && (
                      <p role="alert" className="mt-1 text-[12px] text-[#c93426]">
                        Enter a whole number between 0 and 50,000.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Plan
                    </label>
                    <select
                      aria-label="Plan"
                      className="h-11 w-full rounded-[12px] border border-[#e5e7eb] bg-white px-3.5 text-[14px] text-[#0c0a08] focus:border-[#0c0a08] focus-visible:outline-2 focus-visible:outline-[#0c0a08]/60"
                      value={quick.plan}
                      onChange={(e) =>
                        setQuick({ ...quick, plan: e.target.value as QuickFormState['plan'] })
                      }
                    >
                      <option value="BASIC">Basic · ₹2,499/mo</option>
                      <option value="PRO">Pro · ₹4,999/mo</option>
                      <option value="ULTRA" disabled>
                        Ultra · ₹8,999/mo — Coming Soon
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Morning start
                    </label>
                    <Input
                      type="time"
                      value={quick.morningStart}
                      onChange={(e) => setQuick({ ...quick, morningStart: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Morning end
                    </label>
                    <Input
                      type="time"
                      value={quick.morningEnd}
                      onChange={(e) => setQuick({ ...quick, morningEnd: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 pt-1 text-[13px] font-medium text-[#3f3d3b]">
                  <Switch
                    checked={quick.eveningEnabled}
                    onCheckedChange={(v) => setQuick({ ...quick, eveningEnabled: v })}
                  />
                  Evening shift
                </label>

                {quick.eveningEnabled && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                        Evening start
                      </label>
                      <Input
                        type="time"
                        value={quick.eveningStart}
                        onChange={(e) => setQuick({ ...quick, eveningStart: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                        Evening end
                      </label>
                      <Input
                        type="time"
                        value={quick.eveningEnd}
                        onChange={(e) => setQuick({ ...quick, eveningEnd: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Logins & phone */}
              <div className="space-y-3 border-t border-[#e5e7eb] pt-4">
                <h3 className="text-[13px] font-semibold text-[#0c0a08]">Logins and contact</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Doctor Gmail *
                    </label>
                    <Input
                      type="email"
                      placeholder="doctor@gmail.com"
                      value={quick.doctorEmail}
                      onChange={(e) => setQuick({ ...quick, doctorEmail: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Reception Gmail *
                    </label>
                    <Input
                      type="email"
                      placeholder="reception@gmail.com"
                      value={quick.clinicEmail}
                      onChange={(e) => setQuick({ ...quick, clinicEmail: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Receptionist name *
                    </label>
                    <Input
                      placeholder="Priya Nair"
                      value={quick.receptionistName}
                      onChange={(e) => setQuick({ ...quick, receptionistName: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                      Reception mobile (10 digits) *
                    </label>
                    <div className="relative">
                      <Input
                        type="tel"
                        inputMode="numeric"
                        pattern="[6-9][0-9]{9}"
                        maxLength={10}
                        placeholder="9845011223"
                        value={phoneDigits}
                        aria-invalid={phoneInvalid || undefined}
                        onChange={(e) =>
                          setQuick({ ...quick, whatsappNumber: capPhoneInput(e.target.value) })
                        }
                        className={cn(
                          'pr-16 font-mono tabular-nums tracking-wider',
                          phoneDigits.length > 0 &&
                            phoneDigits.length < 10 &&
                            'border-[#ffa64d] focus:border-[#ffa64d]',
                          phoneInvalid && 'border-[#f26052] focus:border-[#f26052]',
                          phoneComplete && 'border-[#16ca2e]/70 focus:border-[#16ca2e]'
                        )}
                        required
                      />
                      <span
                        className={cn(
                          'pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium tabular-nums',
                          phoneComplete
                            ? 'text-[#127a21]'
                            : phoneInvalid
                            ? 'text-[#c93426]'
                            : 'text-[#6d6c6b]'
                        )}
                      >
                        {phoneDigits.length}/10{' '}
                        {phoneComplete && (
                          <CheckCircle2 className="inline h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                        {phoneInvalid && (
                          <AlertCircle className="inline h-3.5 w-3.5" strokeWidth={1.75} />
                        )}
                      </span>
                    </div>
                    {phoneDigits.length > 0 && phoneDigits.length < 10 && (
                      <p className="mt-1 text-[12px] text-[#6d6c6b]">
                        {10 - phoneDigits.length} digits remaining
                      </p>
                    )}
                    {phoneInvalid && (
                      <p role="alert" className="mt-1 text-[12px] font-medium text-[#c93426]">
                        Must be 10 digits starting with 6, 7, 8 or 9.
                      </p>
                    )}
                  </div>
                </div>

                {/* Logo upload */}
                <div className="flex items-center gap-3 pt-1">
                  <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#d3d3d3] bg-[#f4f2f0] px-4 text-[13px] font-medium text-[#3f3d3b] transition-colors hover:bg-[#f4f2f0]">
                    <Upload className="h-4 w-4 text-[#6d6c6b]" strokeWidth={1.6} />
                    <span>{quick.logoUrl ? 'Change hospital logo' : 'Upload hospital logo (optional)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) readLogoFile(file, (url) => setQuick((q) => ({ ...q, logoUrl: url })));
                      }}
                    />
                  </label>
                  {quick.logoUrl && (
                    <img
                      src={quick.logoUrl}
                      alt="Hospital logo"
                      className="h-11 w-11 shrink-0 rounded-[10px] border border-[#e5e7eb] bg-white object-contain p-0.5"
                    />
                  )}
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-[12px] border border-[#f26052]/25 bg-[#f26052]/8 px-3.5 py-2.5 text-[13px] font-medium text-[#b93225]"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[#e5e7eb] pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="subtle"
                  onClick={() => setAddHospitalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={quickMutation.isPending}>
                  {quickMutation.isPending ? 'Creating…' : 'Create clinic and logins'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Hospital Detail Drawer */}
      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelectedId(null)}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-3">
                  {selected.logoUrl ? (
                    <img
                      src={selected.logoUrl}
                      alt={selected.name}
                      className="h-10 w-10 shrink-0 rounded-[10px] border border-[#e5e7eb] bg-white object-contain p-0.5"
                    />
                  ) : (
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white"
                      style={{ backgroundColor: selected.brandColor || '#1a1919' }}
                    >
                      <Building2 className="h-5 w-5" strokeWidth={1.6} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <SheetTitle className="truncate">{selected.name}</SheetTitle>
                    <SheetDescription className="font-mono text-[12px] tabular-nums">
                      /track/{selected.slug} · {selected.plan} · {selected._count.patients} patients
                      · {selected._count.queueTokens} tokens
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <Tabs defaultValue="subscription" className="mt-4">
                <TabsList className="w-full justify-start">
                  <TabsTrigger value="subscription">Subscription</TabsTrigger>
                  <TabsTrigger value="staff">Staff</TabsTrigger>
                  <TabsTrigger value="branding">Branding</TabsTrigger>
                </TabsList>

                <TabsContent value="subscription" className="mt-4 space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant={selected.status === 'ACTIVE' ? 'danger' : 'primary'}
                      onClick={() =>
                        patchMutation.mutate({
                          clinicId: selected.id,
                          status: selected.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                        })
                      }
                    >
                      <Power className="h-3.5 w-3.5" strokeWidth={1.6} />
                      {selected.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </Button>
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() =>
                        patchMutation.mutate({ clinicId: selected.id, extendDays: 30 })
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                      Renew +30d
                    </Button>
                    <select
                      aria-label="Subscription plan"
                      className="h-9 rounded-[6px] border border-[#e5e7eb] bg-white px-3.5 text-[13px] text-[#0c0a08] focus:border-[#0c0a08] focus-visible:outline-2 focus-visible:outline-[#0c0a08]/60"
                      value={selected.plan}
                      onChange={(e) =>
                        patchMutation.mutate({ clinicId: selected.id, plan: e.target.value })
                      }
                    >
                      <option value="BASIC">BASIC</option>
                      <option value="PRO">PRO</option>
                      <option value="ULTRA" disabled>
                        ULTRA — Coming Soon
                      </option>
                    </select>
                  </div>

                  <Accordion type="single" defaultValue="modules">
                    <AccordionItem value="modules">
                      <AccordionTrigger>
                        <div className="flex items-center justify-between pr-2">
                          <span>Enabled modules</span>
                          <span className="font-mono text-[12px] text-[#6d6c6b] tabular-nums">
                            {selected.modules.filter((m) => m.enabled).length}/{MODULE_CATALOG.length}
                          </span>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-2.5">
                        {MODULE_CATALOG.map((mod) => {
                          const current = selected.modules.find((m) => m.moduleKey === mod.key);
                          const enabled = current?.enabled ?? false;
                          return (
                            <div
                              key={mod.key}
                              className="flex items-center justify-between gap-3 rounded-[10px] border border-[#e5e7eb] bg-white p-3"
                            >
                              <div>
                                <div className="text-[14px] font-normal text-[#0c0a08]">
                                  {mod.label}
                                </div>
                                <div className="text-[12px] text-[#6d6c6b]">{mod.description}</div>
                              </div>
                              <Switch
                                aria-label={`${mod.label} module`}
                                checked={enabled}
                                onCheckedChange={(checked) =>
                                  patchMutation.mutate({
                                    clinicId: selected.id,
                                    moduleToggle: { moduleKey: mod.key, enabled: checked },
                                  })
                                }
                              />
                            </div>
                          );
                        })}
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="doctor-status">
                      <AccordionTrigger>Doctor status options</AccordionTrigger>
                      <AccordionContent className="space-y-2.5">
                        <p className="text-[12px] text-[#6d6c6b]">
                          Shown on reception and doctor screens and the patient track page. Turn off In Ward if this clinic has no ward.
                        </p>
                        {statusOptions.map((opt) => (
                          <div
                            key={opt.value}
                            className="flex items-center gap-3 rounded-[10px] border border-[#e5e7eb] bg-white p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <Input
                                aria-label={`Label for ${opt.value} doctor status`}
                                value={opt.label}
                                maxLength={40}
                                onChange={(e) =>
                                  updateStatusOption(opt.value, { label: e.target.value })
                                }
                              />
                              <div className="mt-1 text-[11px] text-[#6d6c6b]">
                                {opt.value}
                                {opt.value === 'in' ? ' · always on' : ''}
                              </div>
                            </div>
                            <Switch
                              aria-label={`Show ${opt.label || opt.value} doctor status`}
                              checked={opt.enabled}
                              disabled={opt.value === 'in'}
                              onCheckedChange={(checked) =>
                                updateStatusOption(opt.value, { enabled: checked })
                              }
                            />
                          </div>
                        ))}
                        <Button
                          size="sm"
                          disabled={
                            patchMutation.isPending || statusOptions.some((o) => !o.label.trim())
                          }
                          onClick={() =>
                            patchMutation.mutate(
                              { clinicId: selected.id, doctorStatusOptions: statusOptions },
                              {
                                onSuccess: () => {
                                  setStatusDraft(null);
                                  toast.success('Doctor status options saved');
                                },
                              }
                            )
                          }
                        >
                          {patchMutation.isPending ? 'Saving…' : 'Save status options'}
                        </Button>
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="ultra">
                      <AccordionTrigger>
                        <div className="flex items-center justify-between pr-2">
                          <span>Ultra controls</span>
                          <Badge variant="neutral">Coming Soon</Badge>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="space-y-2.5">
                        {(
                          [
                            ['Payment Gateway', 'paymentGatewayEnabled', selected.paymentGatewayEnabled],
                            [
                              'WhatsApp Cloud API',
                              'whatsappCloudApiEnabled',
                              selected.whatsappCloudApiEnabled,
                            ],
                          ] as const
                        ).map(([label, key, val]) => (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-3 rounded-[10px] border border-[#e5e7eb] bg-white p-3"
                          >
                            <div>
                              <div className="text-[14px] font-normal text-[#0c0a08]">{label}</div>
                              <div className="text-[12px] text-[#6d6c6b]">
                                {selected.plan === 'ULTRA'
                                  ? 'Toggle for this clinic'
                                  : 'Ultra plan only — Basic and Pro use WhatsApp links'}
                              </div>
                            </div>
                            <Switch
                              aria-label={label}
                              checked={selected.plan === 'ULTRA' && Boolean(val)}
                              disabled={selected.plan !== 'ULTRA'}
                              onCheckedChange={(checked) =>
                                patchMutation.mutate({ clinicId: selected.id, [key]: checked })
                              }
                            />
                          </div>
                        ))}
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem value="danger">
                      <AccordionTrigger className="text-[#991b1b] hover:bg-[#fef2f2]">
                        Delete hospital
                      </AccordionTrigger>
                      <AccordionContent className="space-y-3 bg-[#fef2f2]/60">
                        <p className="text-[12px] text-[#991b1b]">
                          Permanently deletes {selected.name}, its logins, patients, tokens, and
                          invoices. This cannot be undone.
                        </p>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget({ id: selected.id, name: selected.name });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                          {deleteMutation.isPending ? 'Deleting…' : 'Delete hospital'}
                        </Button>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </TabsContent>

                <TabsContent value="staff" className="mt-4 space-y-3">
                  {selected.users.map((u) => (
                    <div
                      key={u.id}
                      className="space-y-3 rounded-[12px] border border-[#e5e7eb] bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-[#0c0a08]">
                            {u.name}
                          </div>
                          <div className="truncate text-[12px] text-[#6d6c6b]">{u.email}</div>
                        </div>
                        <Badge variant={u.role === 'DOCTOR' ? 'blue' : 'neutral'}>{u.role}</Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="subtle"
                          size="sm"
                          onClick={() => {
                            setEmailTarget({ id: u.id, name: u.name, email: u.email });
                            setNewEmail(u.email);
                            setEmailError('');
                          }}
                        >
                          <Mail className="h-3.5 w-3.5" strokeWidth={1.6} />
                          Edit email
                        </Button>
                        <Button
                          type="button"
                          variant="subtle"
                          size="sm"
                          onClick={() => {
                            setResetTarget({ id: u.id, name: u.name, email: u.email });
                            setResetPass('');
                            setResetConfirm('');
                            setResetError('');
                            setResetSuccess('');
                          }}
                        >
                          <KeyRound className="h-3.5 w-3.5" strokeWidth={1.6} />
                          Reset password
                        </Button>
                        <div className="ml-auto flex items-center gap-2">
                          <span className="text-[12px] text-[#6d6c6b]">
                            {u.isActive ? 'Active' : 'Disabled'}
                          </span>
                          <Switch
                            aria-label={`Toggle ${u.name} active status`}
                            checked={u.isActive}
                            onCheckedChange={(checked) =>
                              patchMutation.mutate({
                                clinicId: selected.id,
                                toggleUser: { userId: u.id, isActive: checked },
                              })
                            }
                          />
                        </div>
                      </div>

                      {u.role === 'RECEPTIONIST' && (
                        <div className="border-t border-[#e5e7eb] pt-2.5">
                          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-[#3f3d3b]">
                            <ShieldCheck className="h-3.5 w-3.5 text-[#0c0a08]" strokeWidth={1.6} />
                            Permissions
                          </p>
                          <div className="grid grid-cols-2 gap-1.5 text-[12px]">
                            {MODULE_CATALOG.map((m) => {
                              const perm = u.userPermissions.find((p) => p.moduleKey === m.key) ?? {
                                moduleKey: m.key,
                                canRead: m.key !== 'SETTINGS',
                                canCreate: m.key !== 'SETTINGS',
                                canUpdate: m.key !== 'SETTINGS',
                                canDelete: false,
                              };
                              return (
                                <label
                                  key={m.key}
                                  className="flex items-center justify-between rounded-[8px] border border-[#e5e7eb] px-2.5 py-1.5 text-[#3f3d3b]"
                                >
                                  <span className="truncate">{m.label}</span>
                                  <input
                                    type="checkbox"
                                    checked={perm.canRead && perm.canUpdate}
                                    onChange={(e) => {
                                      const on = e.target.checked;
                                      const nextPerms = MODULE_CATALOG.map((mc) => {
                                        const existing = u.userPermissions.find(
                                          (p) => p.moduleKey === mc.key
                                        ) ?? {
                                          moduleKey: mc.key,
                                          canRead: mc.key !== 'SETTINGS',
                                          canCreate: mc.key !== 'SETTINGS',
                                          canUpdate: mc.key !== 'SETTINGS',
                                          canDelete: false,
                                        };
                                        return mc.key === m.key
                                          ? {
                                              moduleKey: mc.key,
                                              canRead: on,
                                              canCreate: on,
                                              canUpdate: on,
                                              canDelete: false,
                                            }
                                          : {
                                              moduleKey: mc.key,
                                              canRead: existing.canRead,
                                              canCreate: existing.canCreate,
                                              canUpdate: existing.canUpdate,
                                              canDelete: existing.canDelete,
                                            };
                                      });
                                      patchMutation.mutate({
                                        clinicId: selected.id,
                                        updateUserPermissions: {
                                          userId: u.id,
                                          permissions: nextPerms,
                                        },
                                      });
                                    }}
                                    className="h-3.5 w-3.5 accent-[#0c0a08]"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="branding" className="mt-4 space-y-4">
                  <p className="text-[13px] text-[#6d6c6b]">
                    Upload a new hospital logo or update the invoice and track accent color.
                  </p>
                  <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#d3d3d3] bg-[#f4f2f0] px-4 text-[13px] font-medium text-[#3f3d3b] transition-colors hover:bg-[#f4f2f0]">
                    <Upload className="h-4 w-4 text-[#6d6c6b]" strokeWidth={1.6} />
                    <span>Upload hospital logo (PNG / JPG)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          readLogoFile(f, (url) =>
                            patchMutation.mutate({
                              clinicId: selected.id,
                              branding: { logoUrl: url },
                            })
                          );
                        }
                      }}
                    />
                  </label>
                  <div className="flex items-center gap-3 rounded-[12px] border border-[#e5e7eb] bg-white p-3.5">
                    <span className="text-[13px] font-medium text-[#3f3d3b]">Brand color</span>
                    <input
                      type="color"
                      value={selected.brandColor || '#1a1919'}
                      onChange={(e) =>
                        patchMutation.mutate({
                          clinicId: selected.id,
                          branding: { brandColor: e.target.value },
                        })
                      }
                      className="ml-auto h-8 w-11 cursor-pointer rounded-[6px] border border-[#e5e7eb]"
                    />
                    <span className="font-mono text-[12px] text-[#6d6c6b]">
                      {selected.brandColor}
                    </span>
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete Hospital Modal */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              This permanently deletes the hospital, its clinic login, patients, tokens, and
              invoices. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <p
              role="alert"
              className="mb-3 rounded-[10px] border border-[#f26052]/25 bg-[#f26052]/8 px-3 py-2 text-[13px] font-medium text-[#b93225]"
            >
              {deleteError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="subtle"
              disabled={deleteMutation.isPending}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={!deleteTarget || deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
              {deleteMutation.isPending ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Staff Password Dialog */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(open) => !open && setResetTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset staff password</DialogTitle>
            <DialogDescription>
              Set a new password for {resetTarget?.name} ({resetTarget?.email}).
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4 pt-1"
            onSubmit={async (e) => {
              e.preventDefault();
              setResetError('');
              setResetSuccess('');
              if (resetPass.length < 8) {
                setResetError('Password must be at least 8 characters.');
                return;
              }
              if (resetPass !== resetConfirm) {
                setResetError('Passwords do not match.');
                return;
              }
              if (!selected || !resetTarget) return;
              try {
                await patchMutation.mutateAsync({
                  clinicId: selected.id,
                  resetPassword: { userId: resetTarget.id, newPassword: resetPass },
                });
                setResetSuccess(`Password updated for ${resetTarget.name}.`);
                setTimeout(() => setResetTarget(null), 900);
              } catch (err) {
                setResetError(err instanceof Error ? err.message : 'Failed to reset password');
              }
            }}
          >
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                New password
              </label>
              <Input
                type="password"
                minLength={8}
                required
                value={resetPass}
                onChange={(e) => setResetPass(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                Confirm password
              </label>
              <Input
                type="password"
                minLength={8}
                required
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                placeholder="Re-enter password"
              />
            </div>
            {resetError && (
              <p
                role="alert"
                className="rounded-[10px] border border-[#f26052]/25 bg-[#f26052]/8 px-3 py-2 text-[13px] font-medium text-[#b93225]"
              >
                {resetError}
              </p>
            )}
            {resetSuccess && (
              <p className="rounded-[10px] border border-[#16ca2e]/25 bg-[#16ca2e]/8 px-3 py-2 text-[13px] font-medium text-[#127a21]">
                {resetSuccess}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="subtle" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={patchMutation.isPending}>
                {patchMutation.isPending ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Staff Email Dialog */}
      <Dialog open={Boolean(emailTarget)} onOpenChange={(open) => !open && setEmailTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit staff email</DialogTitle>
            <DialogDescription>
              Update the login email for {emailTarget?.name}. A confirmation notice will be sent.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4 pt-1"
            onSubmit={async (e) => {
              e.preventDefault();
              setEmailError('');
              const check = validateEmailSyntax(newEmail);
              if (!check.valid) {
                setEmailError(check.reason || 'Enter a valid email address.');
                return;
              }
              if (!selected || !emailTarget) return;
              try {
                await patchMutation.mutateAsync({
                  clinicId: selected.id,
                  updateUserEmail: { userId: emailTarget.id, newEmail: check.email },
                });
                toast.success(`Email updated to ${check.email}`);
                setEmailTarget(null);
              } catch (err) {
                const msg = err instanceof Error ? err.message : 'Failed to update email';
                setEmailError(msg);
                toast.error(msg);
              }
            }}
          >
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#3f3d3b]">
                New email address
              </label>
              <Input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="doctor@hospital.com"
              />
            </div>
            {emailError && (
              <p
                role="alert"
                className="rounded-[10px] border border-[#f26052]/25 bg-[#f26052]/8 px-3 py-2 text-[13px] font-medium text-[#b93225]"
              >
                {emailError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="subtle" onClick={() => setEmailTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={patchMutation.isPending}>
                {patchMutation.isPending ? 'Saving…' : 'Save email'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
