import { describe, expect, it } from 'vitest';
import {
  buildDefaultRolePermissions,
  computeAvgMins,
  doctorActivityLabel,
  doctorStateBanner,
  trackHeroState,
  estimateWaitMins,
  freshTrackDate,
  trackTokenView,
  formatBookedAt,
  formatEstWait,
  formatInvoiceNo,
  formatOpdHoursFromShifts,
  isClinicPaused,
  isCloudApiEnabled,
  isPaymentEnabled,
  isPaymentEnabledPlan,
  isValidEmail,
  isValidPaymentRef,
  isValidPhone10,
  isValidSlug,
  isValidUpiId,
  normalizePhone10,
  padToken,
  PLAN_ENTITLEMENTS,
  RECEPTIONIST_PRESETS,
  sanitizeDigits,
} from './domain';
import {
  buildBookingWhatsAppPayload,
  parseInboundWhatsApp,
  signInvoicePublicAccess,
  verifyInvoicePublicAccess,
} from './whatsapp';
import { checkRateLimit } from './rate-limit';
import { emitClinicEvent, subscribeClinicEvents } from './events';
import { validateEmailSyntax } from './email-validator';
import { buildWelcomeEmailHtml } from './email';

describe('domain rules', () => {
  it('online payment is Ultra-only (Basic/Pro pay at clinic)', () => {
    expect(isPaymentEnabledPlan('BASIC')).toBe(false);
    expect(isPaymentEnabledPlan('PRO')).toBe(false);
    expect(isPaymentEnabledPlan('ULTRA')).toBe(true);
    expect(PLAN_ENTITLEMENTS.BASIC.priceMonthlyInr).toBe(2499);
    expect(PLAN_ENTITLEMENTS.PRO.priceMonthlyInr).toBe(4999);
    expect(PLAN_ENTITLEMENTS.ULTRA.priceMonthlyInr).toBe(8999);
    // Ultra toggles: plan alone is not enough, superadmin flag required
    expect(isPaymentEnabled({ plan: 'ULTRA', paymentGatewayEnabled: false })).toBe(false);
    expect(isPaymentEnabled({ plan: 'ULTRA', paymentGatewayEnabled: true })).toBe(true);
    expect(isPaymentEnabled({ plan: 'PRO', paymentGatewayEnabled: true })).toBe(false);
    expect(isCloudApiEnabled({ plan: 'ULTRA', whatsappCloudApiEnabled: true })).toBe(true);
    expect(isCloudApiEnabled({ plan: 'BASIC', whatsappCloudApiEnabled: true })).toBe(false);
  });
  it('enforces 3-day grace period before pausing clinic', () => {
    const renew = new Date('2026-12-01T00:00:00Z');
    const withinGrace = new Date('2026-12-03T12:00:00Z').getTime();
    const afterGrace = new Date('2026-12-04T00:00:01Z').getTime();

    expect(isClinicPaused({ status: 'ACTIVE', renewsAt: renew, graceDays: 3 }, withinGrace)).toBe(false);
    expect(isClinicPaused({ status: 'ACTIVE', renewsAt: renew, graceDays: 3 }, afterGrace)).toBe(true);
    expect(isClinicPaused({ status: 'SUSPENDED', renewsAt: renew, graceDays: 3 }, withinGrace)).toBe(true);
  });

  it('computes rolling average wait time from last 12 completed tokens', () => {
    const base = Date.now();
    const tokens = Array.from({ length: 5 }, (_, i) => ({
      status: 'DONE',
      calledAt: new Date(base + i * 600_000),
      doneAt: new Date(base + i * 600_000 + 8 * 60_000),
    }));
    expect(computeAvgMins(tokens, 12)).toBe(8);
    expect(computeAvgMins([], 12)).toBe(12);
  });

  it('doctor state banner in plain words, null when doctor is in', () => {
    expect(doctorStateBanner('in', 'Dr Demo Test')).toBeNull();
    expect(doctorStateBanner('break', 'Dr Demo Test')).toContain('on a break');
    expect(doctorStateBanner('paused', 'Dr Demo Test')).toContain('paused');
    expect(doctorStateBanner('away', 'Dr Demo Test')).toContain('away');
    expect(doctorStateBanner('out', 'Dr Demo Test')).toContain('out');
    expect(doctorStateBanner(undefined)).toBeNull();
  });

  it('est wait = people ahead x avg per patient, formatted consistently', () => {
    // Token 101, 101 waiting, no serving: 100 ahead x 10m — never ~10m
    expect(estimateWaitMins(100, 10)).toBe(1000);
    expect(formatEstWait(1000)).toBe('~16h 40m');
    expect(formatEstWait(estimateWaitMins(1, 10))).toBe('~10m');
    expect(formatEstWait(0)).toBe('~0m');
    expect(formatEstWait(90)).toBe('~1h 30m');
    expect(formatEstWait(120)).toBe('~2h');
    // Serving 002, token101: 98 waiting ahead + serving = 99 ahead x 10m
    expect(formatEstWait(estimateWaitMins(99, 10))).toBe('~16h 30m');
  });

  it('track hero: not started, break, serving without hashtag', () => {
    expect(doctorActivityLabel('in')).toBe('In OPD');
    expect(doctorActivityLabel('break')).toBe('On Break');
    const notStarted = trackHeroState({ servingToken: null, waitingCount: 101, seenToday: 0, doctorState: 'in', doctorName: 'Dr Demo Test' });
    expect(notStarted.kind).toBe('not-started');
    expect(notStarted.big).toContain('not started');
    const brk = trackHeroState({ servingToken: null, waitingCount: 101, seenToday: 0, doctorState: 'break', doctorName: 'Dr Demo Test' });
    expect(brk.big).toBe('On Break');
    const serving = trackHeroState({ servingToken: 2, waitingCount: 99, seenToday: 1, doctorState: 'in', doctorName: 'Dr Demo Test' });
    expect(serving).toEqual({ kind: 'serving', label: 'Now Serving · Dr Demo Test', big: '002' });
    expect(serving.big).not.toContain('#');
  });

  it('stale track link: token not in today queue is not-found, never next', () => {
    // Empty queue, hand-typed ?token=7 (the reported bug)
    expect(trackTokenView(7, [], null, 0)).toEqual({ state: 'not-found', peopleAhead: 0 });
    // Hand-typed number beyond today's tokens
    const today = [{ t: 1, s: 'SERVING' }, { t: 2, s: 'WAITING' }, { t: 3, s: 'WAITING' }];
    expect(trackTokenView(999, today, 1, 2).state).toBe('not-found');
    expect(trackTokenView(7.5, today, 1, 2).state).toBe('not-found');
    // No token in link: general queue view, ahead = waiting count
    expect(trackTokenView(0, today, 1, 2)).toEqual({ state: 'none', peopleAhead: 2 });
    expect(trackTokenView(Number.NaN, today, 1, 2).state).toBe('none');
  });

  it('stale track link: old/future/hand-typed dates never scope the queue', () => {
    expect(freshTrackDate('2026-12-20', '2026-12-20')).toBe('2026-12-20');
    expect(freshTrackDate('2026-12-19', '2026-12-20')).toBe(''); // yesterday link -> today
    expect(freshTrackDate('2026-12-21', '2026-12-20')).toBe('');
    expect(freshTrackDate('garbage', '2026-12-20')).toBe('');
    expect(freshTrackDate('', '2026-12-20')).toBe('2026-12-20'); // missing dt = today
    expect(freshTrackDate(null, '2026-12-20')).toBe('2026-12-20');
    expect(freshTrackDate(undefined, '2026-12-20')).toBe('2026-12-20');
  });
  it('booked-at format DD-MM-YYYY Weekday h:mmam/pm IST', () => {
    expect(formatBookedAt('2026-12-21T07:00:00.000Z')).toBe('21-12-2026 Monday 12:30pm');
    expect(formatBookedAt('2026-12-21T03:35:00.000Z')).toBe('21-12-2026 Monday 9:05am');
    expect(formatBookedAt(null)).toBe(''); expect(formatBookedAt('garbage')).toBe('');
  });

  it('valid track token states preserved: waiting/serving/done/skipped', () => {
    const q = [
      { t: 1, s: 'DONE' }, { t: 2, s: 'SERVING' },
      { t: 3, s: 'WAITING' }, { t: 4, s: 'WAITING' }, { t: 5, s: 'SKIPPED' },
    ];
    expect(trackTokenView(4, q, 2, 2)).toEqual({ state: 'waiting', peopleAhead: 2 }); // 3 + serving 2
    expect(trackTokenView(3, q, 2, 2)).toEqual({ state: 'waiting', peopleAhead: 1 });
    expect(trackTokenView(2, q, 2, 2)).toEqual({ state: 'serving', peopleAhead: 0 });
    expect(trackTokenView(1, q, 2, 2)).toEqual({ state: 'done', peopleAhead: 0 });
    expect(trackTokenView(5, q, 2, 2)).toEqual({ state: 'skipped', peopleAhead: 0 });
    // Not started yet: first waiting token is next, nobody ahead
    expect(trackTokenView(1, [{ t: 1, s: 'WAITING' }], null, 1)).toEqual({ state: 'waiting', peopleAhead: 0 });
  });

  it('builds default OPD RBAC matrix and receptionist presets', () => {
    const rows = buildDefaultRolePermissions('clinic-1');
    const recBilling = rows.find((r) => r.role === 'RECEPTIONIST' && r.moduleKey === 'OPD_BILLING');
    const docQueue = rows.find((r) => r.role === 'DOCTOR' && r.moduleKey === 'OPD_QUEUE');

    expect(recBilling?.canCreate).toBe(false);
    expect(docQueue?.canUpdate).toBe(true);
    expect(PLAN_ENTITLEMENTS.ULTRA.dailyTokenCap).toBe(400);
    expect(padToken(7)).toBe('007');
    expect(RECEPTIONIST_PRESETS.FRONT_DESK.permissions.find((p) => p.moduleKey === 'SETTINGS')?.canUpdate).toBe(false);
    expect(RECEPTIONIST_PRESETS.SENIOR_RECEPTIONIST.permissions.find((p) => p.moduleKey === 'SETTINGS')?.canUpdate).toBe(true);
  });

  it('formats OPD hours from shift timings', () => {
    const formatted = formatOpdHoursFromShifts({
      Morning: { start: '09:00', end: '13:00', enabled: true },
      Evening: { start: '17:30', end: '20:30', enabled: true },
    });
    expect(formatted).toContain('9:00 AM - 1:00 PM');
    expect(formatted).toContain('5:30 PM - 8:30 PM');
  });

  it('parses Meta WhatsApp Cloud API inbound BOOK-slug message', () => {
    const parsed = parseInboundWhatsApp({
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: 'Aarav' } }],
                messages: [{ from: '919845011223', text: { body: 'BOOK-sanjeevani-hospital' } }],
              },
            },
          ],
        },
      ],
    });
    expect(parsed?.clinicSlug).toBe('sanjeevani-hospital');
    expect(parsed?.waId).toBe('919845011223');
    expect(parsed?.profileName).toBe('Aarav');
  });

  it('builds exact short WhatsApp message, no invoice for Basic/Pro', () => {
    const payload = buildBookingWhatsAppPayload({
      clinicName: 'Sharma Clinic',
      clinicSlug: 'sharma-clinic',
      countryCode: '91',
      patientName: 'Aarav',
      patientPhone: '9845011223',
      doctorName: 'Dr. Rakesh Sharma',
      doctorId: 'doc-2',
      tokenNumber: 12,
      shift: 'Morning',
      dateKey: '2026-12-16',
      invoiceId: 'inv-123',
      invoiceNo: 'INV-20261216-0001',
      amountPaid: 400,
      paymentMethod: 'CASH',
      baseUrl: 'https://opd.example.com',
    });
    expect(payload.messageText).toBe(`Thank you for booking appointment in Sharma Clinic\nName: Aarav\nToken: #012\nLink: ${payload.trackUrl}`);
    expect(payload.invoiceUrl).toBeNull();

    expect(payload.whatsappUrl).toContain('https://wa.me/919845011223?text=');
    expect(payload.trackUrl).toContain('doctorId=doc-2');
    expect(payload.trackUrl).toContain('/track/sharma-clinic?token=12');

    const sig = signInvoicePublicAccess('inv-123');
    expect(verifyInvoicePublicAccess('inv-123', sig)).toBe(true);
    expect(verifyInvoicePublicAccess('inv-123', 'bad-sig')).toBe(false);
  });

  it('normalizes and validates 10-digit patient mobile numbers and clinic fields', () => {
    expect(normalizePhone10('+91 98450-11223')).toBe('9845011223');
    expect(isValidPhone10('9845011223')).toBe(true);
    expect(isValidPhone10('984501122')).toBe(false);
    expect(isValidPhone10('0000000000')).toBe(false);
    expect(isValidPhone10('5123456789')).toBe(false);
    expect(isValidPhone10('6123456789')).toBe(true);
    expect(isValidPhone10('7123456789')).toBe(true);
    expect(isValidPhone10('8123456789')).toBe(true);
    expect(isValidPhone10('+91 99165 12356')).toBe(true);
    expect(isValidPhone10('09916512356')).toBe(true);
    expect(isValidEmail('admin@sanjeevani.hms')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidUpiId('clinic@okaxis')).toBe(true);
    expect(isValidUpiId('invalid-upi')).toBe(false);
    expect(isValidSlug('sanjeevani-hospital')).toBe(true);
    expect(isValidSlug('Bad Slug!')).toBe(false);
    expect(sanitizeDigits('+91 98450 11223', 10)).toBe('9845011223');
    expect(isValidPaymentRef('UPI', '435219876543')).toBe(true);
    expect(isValidPaymentRef('UPI', '123')).toBe(false);
    expect(isValidPaymentRef('CARD', '4829')).toBe(true);
    expect(isValidPaymentRef('CARD', '12')).toBe(false);
  });

  it('formats hospital-date-patient invoice numbers and enforces rate limits', () => {
    expect(formatInvoiceNo('Sanjeevani Hospital', '2026-12-17', 'MRN-00012')).toBe('SANJ-20261217-00012');
    expect(formatInvoiceNo('City Care', '2026-12-17', 'MRN-00005', 2)).toBe('CITY-20261217-00005-2');

    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(false);
  });

  it('delivers clinic-scoped pub/sub events and cleans up listeners', () => {
    const received: string[] = [];
    const unsub = subscribeClinicEvents('clinic-abc', (ev) => received.push(ev.type));
    emitClinicEvent('clinic-abc', 'queue_updated');
    emitClinicEvent('clinic-other', 'queue_updated');
    unsub();
    emitClinicEvent('clinic-abc', 'opd_status_changed');
    expect(received).toEqual(['queue_updated']);
  });

  it('validates email syntax/disposable domains and renders minimal welcome templates', () => {
    expect(validateEmailSyntax('dr.meera@sanjeevani.hms').valid).toBe(true);
    expect(validateEmailSyntax('bad..dot@hospital.com').valid).toBe(false);
    expect(validateEmailSyntax('spam@mailinator.com').valid).toBe(false);

    const docHtml = buildWelcomeEmailHtml({
      to: 'dr.meera@sanjeevani.hms',
      recipientName: 'Dr. Meera Iyer',
      role: 'DOCTOR',
      hospitalName: 'Sanjeevani Hospital',
      hospitalSlug: 'sanjeevani-hospital',
      temporaryPassword: 'Demo@1234',
      loginUrl: 'https://app.example.com/login',
      plan: 'ULTRA',
      renewsAt: new Date('2027-01-17T00:00:00Z'),
    });
    expect(docHtml).toContain('Sanjeevani Hospital');
    expect(docHtml).toContain('QueueForClinic');
    expect(docHtml).toContain('Subscription Plan · ULTRA');

    const recHtml = buildWelcomeEmailHtml({
      to: 'desk@sanjeevani.hms',
      recipientName: 'Ananya',
      role: 'RECEPTIONIST',
      hospitalName: 'Sanjeevani Hospital',
      hospitalSlug: 'sanjeevani-hospital',
      temporaryPassword: 'Demo@1234',
      loginUrl: 'https://app.example.com/login',
    });
    expect(recHtml).toContain('Receptionist');
    expect(recHtml).not.toContain('Subscription Plan');
  });
});
