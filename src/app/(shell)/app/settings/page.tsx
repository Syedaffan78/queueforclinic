'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { capPhoneInput, isValidPhone10, isValidUpiId, MODULE_CATALOG } from '@/lib/domain';
import { fetchJson } from '@/lib/fetch-json';
import { usePermissions } from '@/lib/use-permissions';

interface SettingsResponse {
  clinic: { name: string; slug: string; plan: string; upiId: string; phone: string; opdHours: string; maxDoctors: number };
  doctors: Array<{ id: string; name: string; specialty: string; defaultMins: number; consultationFee: number }>;
  staff: Array<{ id: string; name: string; email: string; role: string }>;
  modules: Array<{ moduleKey: string; enabled: boolean }>;
  rolePermissions: Array<{
    role: string;
    moduleKey: string;
    canRead: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  }>;
}

const ROLES = ['RECEPTIONIST'] as const;

export default function SettingsPage() {
  const qc = useQueryClient();
  const { isClinicAdmin } = usePermissions();
  const [selectedRole, setSelectedRole] = useState<string>('RECEPTIONIST');
  const [docDialog, setDocDialog] = useState(false);
  const [staffDialog, setStaffDialog] = useState(false);
  const [docForm, setDocForm] = useState({ name: '', specialty: 'General Physician' });
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', role: 'RECEPTIONIST' });
  const [clinicForm, setClinicForm] = useState({ name: '', phone: '', upiId: '', opdHours: '' });
  const [profileSaved, setProfileSaved] = useState(false);
  const [feeDraft, setFeeDraft] = useState<Record<string, string>>({});
  const [receptionForm, setReceptionForm] = useState({ name: '', email: '' });

  const { data, isLoading, isError, error, refetch } = useQuery<SettingsResponse>({
    queryKey: ['clinic-settings'],
    queryFn: () => fetchJson<SettingsResponse>('/api/settings', { cache: 'no-store' }),
  });

  // Fill the profile form once. Later refetches (fee/permission saves
  // invalidate settings) must never overwrite typed, unsaved edits.
  const clinicFormInit = useRef(false);
  useEffect(() => {
    if (data?.clinic && !clinicFormInit.current) {
      clinicFormInit.current = true;
      setClinicForm({
        name: data.clinic.name ?? '',
        phone: data.clinic.phone ?? '',
        upiId: data.clinic.upiId ?? '',
        opdHours: data.clinic.opdHours ?? '',
      });
    }
  }, [data?.clinic]);

  const patch = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not update settings');
      }
      return res.json();
    },
    onSuccess: () => {
      setDocDialog(false);
      setStaffDialog(false);
      qc.invalidateQueries({ queryKey: ['clinic-settings'] });
      qc.invalidateQueries({ queryKey: ['me-permissions'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const enabledModules = new Set((data?.modules ?? []).filter((m) => m.enabled).map((m) => m.moduleKey));

  return (
    <AppShell>
      <div className="space-y-8 py-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[14px] text-[#6d6c6b]">{data?.clinic.plan} Plan · {data?.clinic.slug}</p>
            <h1 className="text-[36px] font-normal tracking-[-0.015em] text-[#0c0a08]">Clinic Settings</h1>
          </div>
        </div>

        {isError && (
          <Card surface="white" className="flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/60">
            <p className="text-[14px] text-red-700">
              {error instanceof Error ? error.message : 'Unable to load clinic settings.'}
            </p>
            <Button size="sm" variant="subtle" onClick={() => refetch()}>
              Retry
            </Button>
          </Card>
        )}
        {isLoading && !data ? (
          <Card surface="white" className="space-y-4" role="status" aria-label="Loading clinic settings">
            <div className="flex gap-2">
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-24 rounded-lg" />
              <Skeleton className="h-9 w-20 rounded-lg" />
            </div>
            <TableRowsSkeleton rows={5} cols={4} />
          </Card>
        ) : (
        <>
        {!isClinicAdmin && (
          <Card surface="white" className="border-amber-200 bg-amber-50/60 py-3 text-[13px] text-amber-900">
            Read-only view — only a Clinic Admin can modify permissions, doctors, staff, or clinic profile.
          </Card>
        )}
        <Tabs defaultValue="permissions">
          <TabsList>
            <TabsTrigger value="permissions">Role Permissions</TabsTrigger>
            <TabsTrigger value="doctors">Doctors ({data?.doctors.length ?? 0}/{data?.clinic.maxDoctors ?? 1})</TabsTrigger>
            <TabsTrigger value="staff">Staff ({data?.staff.length ?? 0})</TabsTrigger>
            <TabsTrigger value="clinic">Profile</TabsTrigger>
          </TabsList>

          {/* Tab 1: Frappe-style Role Permissions */}
          <TabsContent value="permissions">
            <Card surface="white" className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[20px] font-semibold">Role Permission Matrix</h2>
                  <p className="text-[14px] text-[#6d6c6b]">Only enabled modules appear here. Analytics, Settings, shift timings, and delete actions are Doctor login only; reception can manage OPD queue, patients, and scoped counter billing.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRole(r)}
                      className={`rounded-[6px] px-3.5 py-1.5 text-[12px] font-medium cursor-pointer ${
                        selectedRole === r ? 'bg-[#0c0a08] text-white' : 'bg-[#f4f2f0] text-[#474747]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Module</TableHead>
                    <TableHead>Read</TableHead>
                    <TableHead>Create</TableHead>
                    <TableHead>Update</TableHead>
                    <TableHead>Delete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MODULE_CATALOG.filter((m) => enabledModules.has(m.key) && !(selectedRole === 'RECEPTIONIST' && m.key === 'SETTINGS')).map((mod) => {
                    const perm = (data?.rolePermissions ?? []).find(
                      (p) => p.role === selectedRole && p.moduleKey === mod.key
                    ) ?? { canRead: false, canCreate: false, canUpdate: false, canDelete: false };

                    const toggle = (field: 'canRead' | 'canCreate' | 'canUpdate' | 'canDelete') => {
                      patch.mutate({
                        kind: 'PERMISSION',
                        role: selectedRole,
                        moduleKey: mod.key,
                        canRead: perm.canRead,
                        canCreate: perm.canCreate,
                        canUpdate: perm.canUpdate,
                        canDelete: perm.canDelete,
                        [field]: !perm[field],
                      });
                    };

                    return (
                      <TableRow key={mod.key}>
                        <TableCell>
                          <div className="font-medium">{mod.label}</div>
                          <div className="text-[12px] text-[#6d6c6b]">{mod.erpDomain}</div>
                        </TableCell>
                        {(['canRead', 'canCreate', 'canUpdate', 'canDelete'] as const).map((field) => (
                          <TableCell key={field}>
                            <Switch
                              aria-label={`${mod.label} ${field.replace('can', '')}`}
                              checked={selectedRole === 'RECEPTIONIST' && field === 'canDelete' ? false : perm[field]}
                              disabled={!isClinicAdmin || patch.isPending || (selectedRole === 'RECEPTIONIST' && field === 'canDelete')}
                              onCheckedChange={() => toggle(field)}
                            />
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          {/* Tab 2: Doctors */}
          <TabsContent value="doctors">
            <Card surface="white" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] pb-4">
                <div>
                  <h2 className="text-[18px] font-normal text-[#0c0a08]">Doctors</h2>
                  <p className="text-[13px] text-[#6d6c6b]">Manage consultation fees used on new walk-in tokens and invoices.</p>
                </div>
                {false && (
                  <Button size="sm" onClick={() => setDocDialog(true)}>
                    <AnimatedIcon icon={Plus} className="h-4 w-4" />
                    Add Doctor
                  </Button>
                )}
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Specialty</TableHead>
                    <TableHead className="text-right">Avg Consult</TableHead>
                    <TableHead className="text-right">Consultation Fee</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.doctors ?? []).map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <div className="text-[14px] font-normal text-[#0c0a08]">{d.name}</div>
                      </TableCell>
                      <TableCell className="text-[#6d6c6b]">{d.specialty}</TableCell>
                      <TableCell className="text-right font-mono text-[13px] text-[#3f3d3b] tabular-nums">{d.defaultMins} min</TableCell>
                      <TableCell>
                        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                          <div className="relative flex items-center">
                            <span className="pointer-events-none absolute left-3 text-[13px] text-[#6d6c6b]">₹</span>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={1}
                              aria-label={`Consultation fee for ${d.name}`}
                              className="h-9 w-28 min-w-0 rounded-[8px] pl-7 font-mono tabular-nums"
                              value={feeDraft[d.id] ?? String(d.consultationFee ?? 500)}
                              onChange={(e) => setFeeDraft((p) => ({ ...p, [d.id]: e.target.value }))}
                            />
                          </div>
                          <Button
                            size="sm"
                            disabled={patch.isPending || !isClinicAdmin}
                            onClick={() => {
                              const fee = Number(feeDraft[d.id] ?? d.consultationFee);
                              if (!Number.isInteger(fee) || fee < 0) {
                                toast.error('Fee must be a whole number, 0 or more');
                                return;
                              }
                              patch.mutate(
                                { kind: 'UPDATE_DOCTOR_FEE', doctorId: d.id, consultationFee: fee },
                                {
                                  onSuccess: () => {
                                    toast.success(`Fee saved: ₹${fee}`);
                                    qc.invalidateQueries({ queryKey: ['queue'] });
                                  },
                                }
                              );
                            }}
                          >
                            {patch.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Save Fee
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          {/* Tab 3: Staff */}
          <TabsContent value="staff">
            <Card surface="white" className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] pb-4">
                <div>
                  <h2 className="text-[18px] font-normal text-[#0c0a08]">Staff Directory</h2>
                  <p className="text-[13px] text-[#6d6c6b]">Active clinic logins for doctors and front-desk reception.</p>
                </div>
                {false && (
                  <Button size="sm" onClick={() => setStaffDialog(true)}>
                    <AnimatedIcon icon={Plus} className="h-4 w-4" />
                    Add Staff
                  </Button>
                )}
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Role</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.staff ?? []).map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="text-[14px] font-normal text-[#0c0a08]">{s.name}</TableCell>
                      <TableCell className="font-mono text-[13px] text-[#6d6c6b]">{s.email}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant={s.role === 'DOCTOR' ? 'dark' : 'neutral'}>{s.role}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] p-4 sm:p-5">
                <div className="mb-4">
                  <h3 className="text-[15px] font-normal text-[#0c0a08]">Change Reception Login</h3>
                  <p className="mt-0.5 text-[13px] text-[#6d6c6b]">
                    Replace the receptionist Gmail when staff changes. The previous login stops immediately and the new Gmail receives a password email.
                  </p>
                </div>
                <form
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    patch.mutate(
                      { kind: 'CHANGE_RECEPTION_EMAIL', ...receptionForm },
                      {
                        onSuccess: () => {
                          toast.success('Reception login changed. Password mail sent.');
                          setReceptionForm({ name: '', email: '' });
                        },
                      }
                    );
                  }}
                >
                  <div>
                    <label htmlFor="reception-name" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      New Receptionist Name
                    </label>
                    <Input
                      id="reception-name"
                      className="bg-white"
                      placeholder="Full name"
                      value={receptionForm.name}
                      onChange={(e) => setReceptionForm({ ...receptionForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reception-email" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      New Reception Gmail
                    </label>
                    <Input
                      id="reception-email"
                      className="bg-white"
                      placeholder="reception@gmail.com"
                      type="email"
                      value={receptionForm.email}
                      onChange={(e) => setReceptionForm({ ...receptionForm, email: e.target.value })}
                      required
                    />
                  </div>
                  <Button type="submit" className="sm:col-span-2 lg:col-span-1" disabled={patch.isPending || !isClinicAdmin}>
                    {patch.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {patch.isPending ? 'Updating…' : 'Change Login'}
                  </Button>
                </form>
              </div>
            </Card>
          </TabsContent>

          {/* Tab 4: Clinic Profile */}
          <TabsContent value="clinic">
            <Card surface="white" className="max-w-3xl space-y-5">
              <div className="border-b border-[#e5e7eb] pb-4">
                <h2 className="text-[18px] font-normal text-[#0c0a08]">Clinic Profile</h2>
                <p className="mt-0.5 text-[13px] text-[#6d6c6b]">Updates appear on patient trackers and PDF invoices.</p>
              </div>
              <form
                className="space-y-5"
                onChange={() => setProfileSaved(false)}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (clinicForm.name.trim().length < 2) {
                    toast.error('Clinic name must be at least 2 characters.');
                    return;
                  }
                  if (clinicForm.phone && !isValidPhone10(clinicForm.phone)) {
                    toast.error('Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9), or leave it blank.');
                    return;
                  }
                  if (!isValidUpiId(clinicForm.upiId)) {
                    toast.error('Enter a valid UPI ID (like clinic@okaxis), or leave it blank.');
                    return;
                  }
                  setProfileSaved(false);
                  patch.mutate(
                    { kind: 'CLINIC', ...clinicForm, name: clinicForm.name.trim() },
                    {
                      onSuccess: () => {
                        setProfileSaved(true);
                        toast.success('Clinic profile saved');
                      },
                    }
                  );
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="clinic-name" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      Hospital / Clinic Name
                    </label>
                    <Input id="clinic-name" value={clinicForm.name} onChange={(e) => setClinicForm({ ...clinicForm, name: e.target.value })} required />
                  </div>
                  <div>
                    <label htmlFor="clinic-phone" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      WhatsApp Number (10 digits)
                    </label>
                    <Input
                      id="clinic-phone"
                      type="tel"
                      inputMode="numeric"
                      pattern="[6-9][0-9]{9}"
                      maxLength={10}
                      value={clinicForm.phone}
                      aria-invalid={(clinicForm.phone.length === 10 && !isValidPhone10(clinicForm.phone)) || undefined}
                      onChange={(e) => setClinicForm({ ...clinicForm, phone: capPhoneInput(e.target.value) })}
                      placeholder="9845077880"
                      className="font-mono tabular-nums"
                    />
                    {clinicForm.phone.length > 0 && clinicForm.phone.length < 10 && (
                      <p className="mt-1 text-[12px] text-[#6d6c6b]">
                        Enter all 10 digits ({10 - clinicForm.phone.length} remaining)
                      </p>
                    )}
                    {clinicForm.phone.length === 10 && !isValidPhone10(clinicForm.phone) && (
                      <p role="alert" className="mt-1 text-[12px] text-[#c93426]">
                        Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="clinic-upi" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      UPI ID (Optional)
                    </label>
                    <Input id="clinic-upi" value={clinicForm.upiId} onChange={(e) => setClinicForm({ ...clinicForm, upiId: e.target.value.trim() })} placeholder="clinic@okaxis" />
                  </div>
                  <div>
                    <label htmlFor="clinic-hours" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
                      OPD Hours
                    </label>
                    <Input id="clinic-hours" value={clinicForm.opdHours} onChange={(e) => setClinicForm({ ...clinicForm, opdHours: e.target.value })} placeholder="9:00 AM – 8:00 PM" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[#e5e7eb] pt-4">
                  <div className="min-h-[20px]">
                    {profileSaved && (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#0c0a08]">
                        <Check className="h-4 w-4 text-[#0c0a08]" strokeWidth={1.8} /> Profile saved
                      </span>
                    )}
                  </div>
                  <Button type="submit" disabled={patch.isPending || !isClinicAdmin}>
                    {patch.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {patch.isPending ? 'Saving…' : 'Save Profile'}
                  </Button>
                </div>
              </form>
            </Card>
          </TabsContent>

        </Tabs>

        <Dialog open={docDialog} onOpenChange={setDocDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Doctor</DialogTitle>
              <DialogDescription>Plan allows up to {data?.clinic.maxDoctors ?? 1} active doctors.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <Input placeholder="Dr. Name" value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} />
              <Input placeholder="Specialty" value={docForm.specialty} onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })} />
              <Button className="w-full" onClick={() => patch.mutate({ kind: 'ADD_DOCTOR', ...docForm, defaultMins: 10 })}>
                Save Doctor
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={false && staffDialog} onOpenChange={setStaffDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Staff Login</DialogTitle>
              <DialogDescription>Staff inherits permissions for their assigned role.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Input placeholder="Full Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} />
              <Input placeholder="Email" type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
              <Input placeholder="Password (min 8 chars)" type="password" minLength={8} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} />
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                className="h-11 w-full rounded-[14px] border border-[#e5e7eb] bg-white px-4 text-[16px] md:text-[15px]"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <Button className="w-full" onClick={() => patch.mutate({ kind: 'ADD_STAFF', ...staffForm })}>
                Create Staff Account
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        </>
        )}
      </div>
    </AppShell>
  );
}
