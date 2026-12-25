import type { ModuleKey, PlanTier, UserRole } from '@prisma/client';

export const PLAN_ENTITLEMENTS: Record<
  PlanTier,
  {
    priceMonthlyInr: number;
    maxDoctors: number;
    dailyTokenCap: number;
    defaultModules: ModuleKey[];
  }
> = {
  BASIC: {
    priceMonthlyInr: 2499,
    maxDoctors: 1,
    dailyTokenCap: 70,
    defaultModules: ['OPD_QUEUE', 'PATIENT_MASTER', 'WHATSAPP_QR', 'SETTINGS'],
  },
  PRO: {
    priceMonthlyInr: 4999,
    maxDoctors: 1,
    dailyTokenCap: 150,
    defaultModules: ['OPD_QUEUE', 'PATIENT_MASTER', 'OPD_BILLING', 'WHATSAPP_QR', 'SETTINGS'],
  },
  ULTRA: {
    priceMonthlyInr: 8999,
    maxDoctors: 4,
    dailyTokenCap: 400,
    defaultModules: ['OPD_QUEUE', 'PATIENT_MASTER', 'OPD_BILLING', 'WHATSAPP_QR', 'SETTINGS'],
  },
};

export const planLabel = (plan?: string | null) =>
  plan === 'PRO' ? 'Pro' : plan === 'ULTRA' ? 'Ultra' : 'Basic';
export const hasReportsPlan = (plan?: string | null) => plan === 'PRO' || plan === 'ULTRA';
export const planEntitlements = (plan?: string | null) =>
  PLAN_ENTITLEMENTS[(plan === 'PRO' || plan === 'ULTRA' ? plan : 'BASIC') as PlanTier];
export const dailyLimitMessage = (plan?: string | null) => {
  const ent = planEntitlements(plan);
  return `Daily limit exceeded. Your ${planLabel(plan)} plan allows ${ent.dailyTokenCap} patients per day. Upgrade your plan to add more patients.`;
};

// Online payment + WhatsApp Cloud API are Ultra-only AND superadmin-toggle controlled.
// Basic/Pro: patients pay at clinic, receptionist sends via wa.me.
export const isPaymentEnabledPlan = (plan: PlanTier | string | null | undefined) => plan === 'ULTRA';
export const isPaymentEnabled = (c: { plan?: string | null; paymentGatewayEnabled?: boolean | null } | null | undefined) =>
  c?.plan === 'ULTRA' && c?.paymentGatewayEnabled === true;
export const isCloudApiEnabled = (c: { plan?: string | null; whatsappCloudApiEnabled?: boolean | null } | null | undefined) =>
  c?.plan === 'ULTRA' && c?.whatsappCloudApiEnabled === true;
export const INDIAN_MOBILE_ERROR = 'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9)';

export const MODULE_CATALOG: Array<{
  key: ModuleKey;
  label: string;
  erpDomain: string;
  description: string;
  href: string;
  v1Implemented: boolean;
}> = [
  {
    key: 'OPD_QUEUE',
    label: 'OPD Queue & Reception',
    erpDomain: 'OPD · Queue Control',
    description: 'Walk-in & online tokens, doctor status, live calling.',
    href: '/app/desk',
    v1Implemented: true,
  },
  {
    key: 'PATIENT_MASTER',
    label: 'Patient Master',
    erpDomain: 'OPD · Patient Registry',
    description: 'Phone-deduplicated MRN registry and visit history.',
    href: '/app/patients',
    v1Implemented: true,
  },
  {
    key: 'OPD_BILLING',
    label: 'OPD Billing & Invoices',
    erpDomain: 'Accounts · OPD Invoice',
    description: 'Cash & online fee invoices with hospital branding.',
    href: '/app/billing',
    v1Implemented: true,
  },
  {
    key: 'WHATSAPP_QR',
    label: 'WhatsApp Token Updates',
    erpDomain: 'Integrations · Messaging',
    description: 'Reception-issued tokens, live tracking & WhatsApp links.',
    href: '/app/settings',
    v1Implemented: true,
  },
  {
    key: 'SETTINGS',
    label: 'Hospital Profile & Shifts',
    erpDomain: 'Admin · Branding & Timings',
    description: 'Logo branding, shift timings, and staff access.',
    href: '/app/settings',
    v1Implemented: true,
  },
];

export type PermissionAction = 'canRead' | 'canCreate' | 'canUpdate' | 'canDelete';

export interface ModulePermissionInput {
  moduleKey: ModuleKey;
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export const RECEPTIONIST_PRESETS: Record<
  'SENIOR_RECEPTIONIST' | 'FRONT_DESK' | 'BILLING_DESK',
  {
    label: string;
    description: string;
    permissions: ModulePermissionInput[];
  }
> = {
  SENIOR_RECEPTIONIST: {
    label: 'Senior Receptionist (Full OPD + Timings)',
    description: 'Queue, walk-in patients, cash/online billing, WhatsApp, doctor status & shift timings.',
    permissions: [
      { moduleKey: 'OPD_QUEUE', canRead: true, canCreate: true, canUpdate: true, canDelete: true },
      { moduleKey: 'PATIENT_MASTER', canRead: true, canCreate: true, canUpdate: true, canDelete: false },
      { moduleKey: 'OPD_BILLING', canRead: true, canCreate: true, canUpdate: true, canDelete: false },
      { moduleKey: 'WHATSAPP_QR', canRead: true, canCreate: true, canUpdate: true, canDelete: false },
      { moduleKey: 'SETTINGS', canRead: true, canCreate: false, canUpdate: true, canDelete: false },
    ],
  },
  FRONT_DESK: {
    label: 'Front Desk (Queue & Walk-in Only)',
    description: 'Manage OPD queue, register walk-ins, collect consultation fee & send WhatsApp.',
    permissions: [
      { moduleKey: 'OPD_QUEUE', canRead: true, canCreate: true, canUpdate: true, canDelete: false },
      { moduleKey: 'PATIENT_MASTER', canRead: true, canCreate: true, canUpdate: false, canDelete: false },
      { moduleKey: 'OPD_BILLING', canRead: true, canCreate: true, canUpdate: false, canDelete: false },
      { moduleKey: 'WHATSAPP_QR', canRead: true, canCreate: true, canUpdate: false, canDelete: false },
      { moduleKey: 'SETTINGS', canRead: false, canCreate: false, canUpdate: false, canDelete: false },
    ],
  },
  BILLING_DESK: {
    label: 'Billing & Cash Counter',
    description: 'View queue, collect cash/UPI payments, and print branded invoices.',
    permissions: [
      { moduleKey: 'OPD_QUEUE', canRead: true, canCreate: false, canUpdate: false, canDelete: false },
      { moduleKey: 'PATIENT_MASTER', canRead: true, canCreate: false, canUpdate: false, canDelete: false },
      { moduleKey: 'OPD_BILLING', canRead: true, canCreate: true, canUpdate: true, canDelete: false },
      { moduleKey: 'WHATSAPP_QR', canRead: true, canCreate: true, canUpdate: false, canDelete: false },
      { moduleKey: 'SETTINGS', canRead: false, canCreate: false, canUpdate: false, canDelete: false },
    ],
  },
};

export interface ShiftTimingSlot {
  start: string;
  end: string;
  enabled: boolean;
}

export type ShiftTimingsMap = Record<'Morning' | 'Evening', ShiftTimingSlot>;

export const DEFAULT_SHIFT_TIMINGS: ShiftTimingsMap = {
  Morning: { start: '09:30', end: '13:30', enabled: true },
  Evening: { start: '17:30', end: '20:30', enabled: true },
};

function fmtTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function currentShiftForClinic(
  shifts: Partial<ShiftTimingsMap> | null | undefined,
  now: Date = new Date(),
  timezone = 'Asia/Kolkata'
): 'Morning' | 'Evening' {
  const merged = { ...DEFAULT_SHIFT_TIMINGS, ...(shifts ?? {}) };
  if (merged.Morning?.enabled && !merged.Evening?.enabled) return 'Morning';
  if (merged.Evening?.enabled && !merged.Morning?.enabled) return 'Evening';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const mins = Number(parts.find((x) => x.type === 'hour')?.value ?? 0) * 60 + Number(parts.find((x) => x.type === 'minute')?.value ?? 0);
  const [eh, em] = (merged.Evening?.start || '17:30').split(':').map(Number);
  return mins >= eh * 60 + em ? 'Evening' : 'Morning';
}

export function formatOpdHoursFromShifts(shifts: Partial<ShiftTimingsMap> | null | undefined): string {
  const merged = { ...DEFAULT_SHIFT_TIMINGS, ...(shifts ?? {}) };
  const parts: string[] = [];
  if (merged.Morning?.enabled) {
    parts.push(`Morning ${fmtTime12h(merged.Morning.start)} - ${fmtTime12h(merged.Morning.end)}`);
  }
  if (merged.Evening?.enabled) {
    parts.push(`Evening ${fmtTime12h(merged.Evening.start)} - ${fmtTime12h(merged.Evening.end)}`);
  }
  return parts.join(' · ') || 'OPD Closed';
}

export interface OpdOpenState {
  closed: boolean;
  nextOpening: { dayOffset: 0 | 1; shift: 'Morning' | 'Evening'; time: string } | null;
}

/**
 * Patient-facing open/closed from the clinic's own shift timings (clinic tz).
 * Outside every enabled shift the clinic is closed, even if doctorState was
 * left on 'in'; nextOpening is the next enabled shift start, today or tomorrow.
 */
export function opdOpenState(
  shifts: Partial<ShiftTimingsMap> | null | undefined,
  now: Date = new Date(),
  timezone = 'Asia/Kolkata'
): OpdOpenState {
  const merged = { ...DEFAULT_SHIFT_TIMINGS, ...(shifts ?? {}) };
  const toMins = (hhmm: string) => {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
  };
  const slots = (['Morning', 'Evening'] as const)
    .map((shift) => ({ shift, slot: merged[shift], start: toMins(merged[shift]?.start), end: toMins(merged[shift]?.end) }))
    .filter((s) => s.slot?.enabled && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start)
    .sort((a, b) => a.start - b.start);
  if (slots.length === 0) return { closed: true, nextOpening: null };
  let mins: number;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    mins = Number(parts.find((x) => x.type === 'hour')?.value ?? 0) * 60 + Number(parts.find((x) => x.type === 'minute')?.value ?? 0);
  } catch {
    mins = now.getHours() * 60 + now.getMinutes();
  }
  if (slots.some((s) => mins >= s.start && mins < s.end)) return { closed: false, nextOpening: null };
  const laterToday = slots.find((s) => s.start > mins);
  const next = laterToday ?? slots[0];
  return {
    closed: true,
    nextOpening: { dayOffset: laterToday ? 0 : 1, shift: next.shift, time: fmtTime12h(next.slot.start) },
  };
}

/**
 * Show the closed + next-opening view only outside shift hours AND when
 * nothing is serving, nobody is waiting and nobody is on hold (SKIPPED).
 * An active queue (doctor finishing up / started early, or patients still
 * on hold) always wins over the clock.
 */
export function isTrackClosedView(state: OpdOpenState | null | undefined, servingToken: number | null, waitingCount: number, holdCount = 0): boolean {
  if (!state?.closed) return false;
  return !servingToken && waitingCount === 0 && holdCount === 0;
}

/** No "Your Turn"/"You Are Next" and no 0 wait while the doctor is not seeing patients or the clinic is closed. */
export function trackWaitSuppressed(doctorState: string | null | undefined, closed: boolean): boolean {
  return closed || (!!doctorState && doctorState !== 'in');
}

export function buildDefaultRolePermissions(clinicId: string) {
  const rows: Array<{
    clinicId: string;
    role: UserRole;
    moduleKey: ModuleKey;
    canRead: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
  }> = [];

  const roles: UserRole[] = ['DOCTOR', 'RECEPTIONIST'];

  for (const role of roles) {
    for (const mod of MODULE_CATALOG) {
      if (role === 'DOCTOR') {
        rows.push({
          clinicId,
          role,
          moduleKey: mod.key,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
        });
      } else if (role === 'RECEPTIONIST') {
        const frontDesk = ['OPD_QUEUE', 'PATIENT_MASTER', 'OPD_BILLING'].includes(mod.key);
        rows.push({
          clinicId,
          role,
          moduleKey: mod.key,
          canRead: frontDesk,
          canCreate: frontDesk,
          canUpdate: frontDesk,
          canDelete: false,
        });
      }
    }
  }

  return rows;
}

export function isClinicPaused(
  clinic: { status: string; renewsAt: Date | string; graceDays: number },
  nowMs = Date.now()
): boolean {
  if (clinic.status === 'SUSPENDED') return true;
  const renewDate = typeof clinic.renewsAt === 'string' ? new Date(clinic.renewsAt) : clinic.renewsAt;
  const graceEnd = renewDate.getTime() + clinic.graceDays * 86_400_000;
  return Number.isFinite(graceEnd) && nowMs > graceEnd;
}

export function padToken(n: number): string {
  return String(n).padStart(3, '0');
}

export function formatInvoiceNo(
  clinicName: string,
  dateKey: string,
  patientMrn: string,
  seq = 1
): string {
  const prefix =
    String(clinicName || 'HMS')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'HMS';
  const compactDate = String(dateKey || '').replace(/-/g, '') || new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const patientNo = String(patientMrn || '00000').replace(/^MRN-?/i, '').replace(/[^a-zA-Z0-9]/g, '') || '00000';
  return seq > 1
    ? `${prefix}-${compactDate}-${patientNo}-${seq}`
    : `${prefix}-${compactDate}-${patientNo}`;
}

export function normalizePhone10(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function capPhoneInput(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  // Paste of +91/0-prefixed number: drop prefix once, then hard-cap first 10.
  const local = digits.length > 10 && digits.startsWith('91') ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  return local.slice(0, 10);
}

/** Formats a 10-digit mobile number in 5+5 chunks for readability (Miller's Law). */
export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhone10(raw);
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return digits;
}

export function isValidPhone10(raw: string): boolean {
  const digits = normalizePhone10(raw);
  return /^[6-9][0-9]{9}$/.test(digits) && !/^(\d)\1{9}$/.test(digits);
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim());
}

export function isValidUpiId(raw: string): boolean {
  const v = String(raw || '').trim();
  return v === '' || /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(v);
}

export function isValidSlug(raw: string): boolean {
  return /^[a-z0-9-]{2,40}$/.test(String(raw || '').trim());
}

export function sanitizeDigits(raw: string, maxLen = 10): string {
  const digits = String(raw || '').replace(/\D/g, '');
  // Strip +91 / leading 0 when pasting a full Indian number
  return (digits.length > maxLen ? digits.slice(-maxLen) : digits).slice(0, maxLen);
}

export function isValidPaymentRef(method: 'UPI' | 'CARD' | 'CASH', raw: string): boolean {
  const v = String(raw || '').trim();
  if (method === 'CASH') return true;
  if (method === 'UPI') {
    // 12-digit UTR, alphanumeric txn ref (8-35 chars), or payer UPI ID (name@bank)
    return /^\d{12}$/.test(v) || /^[A-Za-z0-9._-]{8,35}$/.test(v) || /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(v);
  }
  // CARD: 4-16 alphanumeric approval / last-4 reference
  return /^[A-Za-z0-9]{4,16}$/.test(v);
}

export function dateKeyFor(date: Date, timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return date.toISOString().slice(0, 10);
}

export function todayKey(timeZone = 'Asia/Kolkata'): string {
  return dateKeyFor(new Date(), timeZone);
}

/** Doctor status is per-day: yesterday's In Ward/Break never carries over. */
export function effectiveDoctorState(state: string | null | undefined, stateDateKey: string | null | undefined, today: string): string {
  return stateDateKey === today && state ? state : 'not-started';
}

/** UTC [start, end) bounds of a clinic-local calendar day (dateKey in timeZone). */
export function dayBoundsUtc(dateKey: string, timeZone = 'Asia/Kolkata'): { start: Date; end: Date } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  // Offset of timeZone at the guessed instant: local wall time minus UTC.
  const offsetMs = (utcMs: number): number => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      }).formatToParts(new Date(utcMs));
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
      return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - utcMs;
    } catch {
      return 0;
    }
  };
  let start = guess - offsetMs(guess);
  start = guess - offsetMs(start); // settle across a DST edge
  return { start: new Date(start), end: new Date(start + 24 * 60 * 60_000) };
}

/** Booked-at label: 12-04-2026 Wednesday 12:30pm (DD-MM-YYYY Weekday h:mmam/pm, clinic tz). */
export function formatBookedAt(value: Date | string | null | undefined, timeZone = 'Asia/Kolkata'): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone, day: '2-digit', month: '2-digit', year: 'numeric', weekday: 'long',
      hour: 'numeric', minute: '2-digit', hour12: true,
    }).formatToParts(date);
    const get = (t: string) => parts.find((x) => x.type === t)?.value ?? '';
    const ampm = get('dayPeriod').toLowerCase().replace(/\./g, '');
    return `${get('day')}-${get('month')}-${get('year')} ${get('weekday')} ${get('hour')}:${get('minute')}${ampm}`;
  } catch { return ''; }
}

const PRIVATE_IPV4_RE =
  /^(?:127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    // DNS-rebinding style hosts that resolve to caller-chosen IPs
    host === 'localtest.me' ||
    host.endsWith('.localtest.me') ||
    host.endsWith('.nip.io') ||
    host.endsWith('.sslip.io') ||
    host.endsWith('.xip.io')
  ) {
    return true;
  }
  // No IP-literal logo hosts at all (covers IPv4-mapped IPv6 hex form
  // e.g. ::ffff:a9fe:a9fe = 169.254.169.254, and plain public IPs).
  if (host.includes(':') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  if (PRIVATE_IPV4_RE.test(host)) return true;
  // Block IPv6 link-local (fe80::/10), unique-local (fc00::/7), and IPv4-mapped loopback/private
  if (host.includes(':')) {
    if (
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:169.254.') ||
      host.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }
  return false;
}

export const MAX_LOGO_DATA_URI_LEN = 700_000;

/**
 * Validates that a clinic logo URL is safe for browser rendering and server-side PDF fetching
 * (blocks javascript:, SVG/HTML data URIs, credentials in URLs, and loopback/private/metadata SSRF hosts).
 */
export function isSafeLogoUrl(
  raw: string | null | undefined,
  opts: { allowEmpty?: boolean; allowRelative?: boolean } = {}
): boolean {
  const { allowEmpty = true, allowRelative = false } = opts;
  const v = String(raw || '').trim();
  if (!v) return allowEmpty;

  const dataUri = v.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (dataUri) {
    if (v.length > MAX_LOGO_DATA_URI_LEN) return false;
    const kind = dataUri[1].toLowerCase();
    const b64 = dataUri[2];
    // Magic-byte check: decoded header must match the declared image type.
    if (kind === 'png') return b64.startsWith('iVBORw0KGgo');
    if (kind === 'jpeg' || kind === 'jpg') return b64.startsWith('/9j/');
    return b64.startsWith('UklGR'); // webp RIFF header
  }
  if (v.length > 2048) return false;
  if (allowRelative && v.startsWith('/') && !v.startsWith('//')) {
    return true;
  }

  let parsed: URL;
  try {
    parsed = new URL(v);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (isPrivateOrLocalHostname(parsed.hostname)) return false;
  return true;
}

export function computeAvgMins(
  tokens: Array<{ status: string; calledAt: Date | null; doneAt: Date | null }>,
  defaultMins = 10
): number {
  const durations = tokens
    .filter((t) => t.status === 'DONE' && t.calledAt && t.doneAt && t.doneAt > t.calledAt)
    .map((t) => (t.doneAt!.getTime() - t.calledAt!.getTime()) / 60_000)
    .filter((m) => m >= 1 && m <= 90);
  if (durations.length < 3) return Math.max(2, defaultMins || 10);
  const recent = durations.slice(-12);
  return Math.max(2, Math.round(recent.reduce((a, b) => a + b, 0) / recent.length));
}

/**
 * Doctor status options, editable per clinic by Super Admin (label + on/off).
 * Stored as Clinic.doctorStatusOptions Json. 'in' can never be disabled, so
 * the doctor can always come back. Legacy paused/away/out keep working;
 * 'away' is off by default (it was never a desk/doctor button).
 */
export type DoctorStatusValue = 'in' | 'ward' | 'break' | 'not-started' | 'paused' | 'away' | 'out';

export interface DoctorStatusOption {
  value: DoctorStatusValue;
  label: string;
  enabled: boolean;
}

export const DOCTOR_STATUS_VALUES: DoctorStatusValue[] = [
  'in',
  'ward',
  'break',
  'not-started',
  'paused',
  'away',
  'out',
];

export const DEFAULT_DOCTOR_STATUS_OPTIONS: DoctorStatusOption[] = [
  { value: 'in', label: 'In OPD', enabled: true },
  { value: 'ward', label: 'In Ward', enabled: true },
  { value: 'break', label: 'On Break', enabled: true },
  { value: 'not-started', label: 'Not Started', enabled: true },
  { value: 'paused', label: 'Paused', enabled: true },
  { value: 'away', label: 'Away', enabled: false },
  { value: 'out', label: 'Out', enabled: true },
];

/**
 * Any stored/sent shape -> the full canonical list, in fixed order.
 * Accepts the stored array of {value,label,enabled} or a map
 * {ward: {label, enabled} | boolean}. Unknown/duplicate values are dropped,
 * missing ones fall back to defaults, blank labels fall back to the default.
 */
export function normalizeDoctorStatusOptions(input: unknown): DoctorStatusOption[] {
  const byValue = new Map<DoctorStatusValue, { label?: string; enabled?: boolean }>();
  const put = (value: unknown, raw: unknown) => {
    if (!DOCTOR_STATUS_VALUES.includes(value as DoctorStatusValue)) return;
    const v = value as DoctorStatusValue;
    if (byValue.has(v)) return;
    if (typeof raw === 'boolean') byValue.set(v, { enabled: raw });
    else if (raw && typeof raw === 'object') {
      const o = raw as Record<string, unknown>;
      byValue.set(v, {
        label: typeof o.label === 'string' ? o.label : undefined,
        enabled: typeof o.enabled === 'boolean' ? o.enabled : undefined,
      });
    } else byValue.set(v, {});
  };
  if (Array.isArray(input)) {
    for (const item of input) {
      if (item && typeof item === 'object') put((item as Record<string, unknown>).value, item);
    }
  } else if (input && typeof input === 'object') {
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) put(key, value);
  }
  return DEFAULT_DOCTOR_STATUS_OPTIONS.map((def) => {
    const got = byValue.get(def.value);
    return {
      value: def.value,
      label: got?.label?.trim().slice(0, 40) || def.label,
      enabled: def.value === 'in' ? true : (got?.enabled ?? def.enabled),
    };
  });
}

export function doctorStatusOption(
  options: unknown,
  state: string | null | undefined
): DoctorStatusOption | null {
  return normalizeDoctorStatusOptions(options).find((o) => o.value === state) ?? null;
}

export function isDoctorStatusEnabled(options: unknown, state: string | null | undefined): boolean {
  return doctorStatusOption(options, state)?.enabled ?? false;
}

export function enabledDoctorStatusOptions(options: unknown): DoctorStatusOption[] {
  return normalizeDoctorStatusOptions(options).filter((o) => o.enabled);
}

/** Plain-words banner for patient pages when the doctor is not seeing patients. Null = doctor is in. */
export function doctorStateBanner(
  state: string | null | undefined,
  doctorName?: string | null,
  options?: unknown
): string | null {
  const name = doctorName?.trim() || 'Doctor';
  const custom = options !== undefined ? doctorStatusOption(options, state) : null;
  switch (state) {
    case 'ward':
      return custom && custom.label !== 'In Ward'
        ? `${name} · ${custom.label}. Please wait, your token is safe.`
        : `${name} is in the ward right now. Please wait, your token is safe.`;
    case 'not-started':
      return custom && custom.label !== 'Not Started'
        ? `${name} · ${custom.label}. Please wait, your token is safe.`
        : `${name} has not started seeing patients yet. Please wait, your token is safe.`;
    case 'break':
      return `${name} is on a break. Please wait, your token is safe.`;
    case 'paused':
      return `${name} has paused the queue for now. Please wait, your token is safe.`;
    case 'away':
      return `${name} is away right now. Please wait, your token is safe.`;
    case 'out':
      return `${name} is out. Please check with reception.`;
    default:
      return null;
  }
}

/**
 * Estimated wait in minutes for a patient: people ahead x avg minutes per patient.
 * avgWaitMin from the API is per-patient time, NOT total wait — never display it alone as Est. Wait.
 */
export function estimateWaitMins(peopleAhead: number, avgMinsPerPatient: number): number {
  const ahead = Math.max(0, Math.floor(peopleAhead) || 0);
  const per = Math.max(2, Math.round(avgMinsPerPatient) || 10);
  return ahead * per;
}

/** ~10m / ~1h 30m / ~16h 40m — plain, consistent at any queue size. */
export function formatEstWait(mins: number): string {
  const m = Math.max(0, Math.round(mins) || 0);
  if (m < 60) return `~${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `~${h}h ${r}m` : `~${h}h`;
}

/**
 * Track link date guard: a missing dt means today (desk WhatsApp links were
 * built without dt and showed an empty queue). Only today's date may scope
 * the queue; a stale (yesterday), future or hand-typed dt returns '' so the
 * token reads not-found/expired — an old link must never validate against
 * an old day's tokens or show another day's queue.
 */
export function freshTrackDate(dt: string | null | undefined, today: string = todayKey()): string {
  if (!dt) return today;
  return dt === today ? dt : '';
}

/**
 * A present-but-not-today dt is an expired link (410 view), never today.
 * Callers must pass the RAW dt: freshTrackDate('') means today, so converting
 * a stale dt to '' first would silently turn an old link into today's board.
 * Missing dt is not expired (legacy links without dt mean today).
 */
export function isExpiredTrackDate(dt: string | null | undefined, today: string = todayKey()): boolean {
  return !!dt && dt !== today;
}

export type TrackTokenState = 'none' | 'not-found' | 'waiting' | 'serving' | 'done' | 'skipped' | 'cancelled';

/**
 * Patient's own token on the track page. Spotlight/ahead/est-wait are only
 * real when the token exists in today's clinic+shift token list; a stale or
 * hand-typed number is 'not-found', never "You Are Next".
 */
export function trackTokenView(
  myToken: number,
  tokens: Array<{ t: number; s: string }>,
  servingToken: number | null,
  waitingCount: number
): { state: TrackTokenState; peopleAhead: number } {
  if (!Number.isFinite(myToken) || myToken <= 0) return { state: 'none', peopleAhead: waitingCount };
  const entry = Number.isInteger(myToken) ? tokens.find((t) => t.t === myToken) : undefined;
  if (!entry) return { state: 'not-found', peopleAhead: 0 };
  if (entry.s === 'DONE') return { state: 'done', peopleAhead: 0 };
  if (entry.s === 'SERVING' || servingToken === myToken) return { state: 'serving', peopleAhead: 0 };
  if (entry.s === 'CANCELLED') return { state: 'cancelled', peopleAhead: 0 };
  if (entry.s === 'SKIPPED') return { state: 'skipped', peopleAhead: 0 };
  const peopleAhead =
    tokens.filter((t) => t.s === 'WAITING' && t.t < myToken).length +
    (servingToken && servingToken < myToken ? 1 : 0);
  return { state: 'waiting', peopleAhead };
}

/** Doctor activity pill on patient page — always visible, plain words. Clinic options give the custom label. */
export function doctorActivityLabel(state: string | null | undefined, options?: unknown): string {
  if (options !== undefined) {
    const option = doctorStatusOption(options, state);
    if (option) return option.label;
  }
  switch (state) {
    case 'ward': return 'In Ward';
    case 'break': return 'On Break';
    case 'not-started': return 'Not Started';
    case 'paused': return 'Queue Paused';
    case 'away': return 'Away';
    case 'out': return 'Out';
    default: return 'In OPD';
  }
}

export type TrackHero =
  | { kind: 'serving'; label: string; big: string }
  | { kind: 'not-started' | 'between' | 'empty' | 'doctor-away'; label: string; big: string; sub: string };

/** Hero state for patient track page. Never shows a waiting token as serving. */
export function trackHeroState(input: {
  servingToken: number | null;
  waitingCount: number;
  seenToday: number;
  doctorState?: string | null;
  doctorName?: string | null;
  doctorStatusOptions?: unknown;
}): TrackHero {
  const name = input.doctorName?.trim() || 'Doctor';
  if (input.servingToken) {
    return { kind: 'serving', label: `Now Serving · ${name}`, big: padToken(input.servingToken) };
  }
  if (input.doctorState && input.doctorState !== 'in') {
    return {
      kind: 'doctor-away',
      label: `${name} · ${doctorActivityLabel(input.doctorState, input.doctorStatusOptions)}`,
      big: doctorActivityLabel(input.doctorState, input.doctorStatusOptions),
      sub:
        doctorStateBanner(input.doctorState, name, input.doctorStatusOptions) ??
        'Please wait, your token is safe.',
    };
  }
  if (input.waitingCount > 0 && input.seenToday === 0) {
    return {
      kind: 'not-started',
      label: name,
      big: 'Doctor has not started seeing patients yet',
      sub: 'Please wait. Your token is safe, we will call your number here.',
    };
  }
  if (input.waitingCount > 0) {
    return {
      kind: 'between',
      label: name,
      big: 'Next token will be called soon',
      sub: 'Please wait. Your token is safe.',
    };
  }
  return { kind: 'empty', label: `${name} · Queue Open`, big: 'No active wait', sub: 'Call reception to book a token' };
}

/** Family members share one phone: identity is phone + name, never phone alone. */
export function normalizePatientName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function pickPatientByName<T extends { name: string }>(patients: T[], patientName: string): T | null {
  const wanted = normalizePatientName(patientName);
  if (!wanted) return patients[0] ?? null;
  return patients.find((p) => normalizePatientName(p.name) === wanted) ?? null;
}
