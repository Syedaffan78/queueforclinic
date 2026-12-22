import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import { NextRequest } from 'next/server';
import {
  DEFAULT_SHIFT_TIMINGS,
  isExpiredTrackDate,
  isTrackClosedView,
  opdOpenState,
  todayKey,
  trackWaitSuppressed,
} from './domain';
import { TRACK_STRINGS } from './track-i18n';
import { reminderMessage, welcomeMessage } from './whatsapp-messages';

const clinicFindUnique = vi.fn();
const doctorFindMany = vi.fn();
const queueTokenFindMany = vi.fn();

vi.mock('@/lib/db', () => ({
  db: {
    clinic: { findUnique: (...args: unknown[]) => clinicFindUnique(...args) },
    doctor: { findMany: (...args: unknown[]) => doctorFindMany(...args) },
    queueToken: { findMany: (...args: unknown[]) => queueTokenFindMany(...args) },
  },
}));
vi.mock('@/lib/http', async () => {
  const { NextResponse } = await import('next/server');
  return { apiError: () => NextResponse.json({ error: 'Internal server error' }, { status: 500 }) };
});

import { GET as queueGET } from '@/app/api/public/queue/route';

const read = (f: string) => fs.readFileSync(f, 'utf8');
let ipSeq = 0;
const req = (qs: string) =>
  new NextRequest(`http://localhost/api/public/queue?slug=drill-clinic${qs}`, {
    headers: { 'x-real-ip': `10.99.0.${++ipSeq}` },
  });

describe('6: old-date track link is expired (410), never today board', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clinicFindUnique.mockResolvedValue({
      id: 'clinic-1', slug: 'drill-clinic', name: 'Drill Clinic', tagline: '', address: '',
      logoUrl: '', brandColor: '#0075de', phone: '9845011223', opdHours: '9:30 AM - 1:30 PM',
      shiftTimings: DEFAULT_SHIFT_TIMINGS, timezone: 'Asia/Kolkata', status: 'ACTIVE',
      renewsAt: new Date(Date.now() + 30 * 24 * 3600_000), graceDays: 3, opdBookingOpen: true,
    });
    doctorFindMany.mockResolvedValue([
      { id: 'doc-1', name: 'Dr Drill', specialty: 'GP', consultationFee: 0, defaultMins: 10, doctorState: 'in', shifts: [] },
    ]);
    queueTokenFindMany.mockResolvedValue([
      { tokenNumber: 1, status: 'SERVING', calledAt: null, doneAt: null, createdAt: new Date() },
    ]);
  });

  it('raw dt not today (old, future, garbage) => 410 expired, no tokens queried', async () => {
    for (const dt of ['2020-01-01', '2999-01-01', 'garbage']) {
      const res = await queueGET(req(`&dt=${dt}&token=1`));
      expect(res.status).toBe(410);
      const body = await res.json();
      expect(body.expired).toBe(true);
      expect(body.tokens).toEqual([]);
      expect(body.servingToken).toBeNull();
      expect(body.clinic.name).toBe('Drill Clinic'); // expired view header/call button
    }
    expect(doctorFindMany).not.toHaveBeenCalled();
    expect(queueTokenFindMany).not.toHaveBeenCalled();
  });

  it('missing dt and today dt still serve today board', async () => {
    for (const qs of ['&token=1', `&dt=${todayKey('Asia/Kolkata')}&token=1`]) {
      const res = await queueGET(req(qs));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.dateKey).toBe(todayKey('Asia/Kolkata'));
      expect(body.servingToken).toBe(1);
      expect(body.opdState).toHaveProperty('closed');
    }
  });

  it('isExpiredTrackDate: missing is legacy-today, present-not-today is expired', () => {
    expect(isExpiredTrackDate('', '2026-12-23')).toBe(false);
    expect(isExpiredTrackDate(null, '2026-12-23')).toBe(false);
    expect(isExpiredTrackDate('2026-12-23', '2026-12-23')).toBe(false);
    expect(isExpiredTrackDate('2026-12-22', '2026-12-23')).toBe(true);
    expect(isExpiredTrackDate('2026-12-24', '2026-12-23')).toBe(true);
  });

  it('track page passes raw dt and renders 410 as expired view, no polling', () => {
    const page = read('src/app/(shell)/track/[slug]/page.tsx');
    expect(page).toContain("const dt = search.get('dt') || '';");
    expect(page).not.toContain('freshTrackDate');
    expect(page).toContain('res.status === 410');
    // Expired/invalid/paused all show queue-paused + call reception; DONE keeps met-doctor screen
    expect(page).toContain('t.queuePausedNow');
    expect(page).toContain('t.callReceptionForHelp');
    expect(page).not.toContain('tokenNotFound');
    expect(page).toContain('t.metDoctor');
    expect(page).toContain('t.getWellSoon');
    expect(page).toContain('d?.expired) return false');
  });
});

describe('7: break/closed patient state', () => {
  it('opdOpenState from shift timings in clinic timezone (IST = UTC+5:30)', () => {
    // 07:30 IST, before morning
    expect(opdOpenState(DEFAULT_SHIFT_TIMINGS, new Date('2026-12-23T02:00:00Z')))
      .toEqual({ closed: true, nextOpening: { dayOffset: 0, shift: 'Morning', time: '9:30 AM' } });
    // 10:30 IST, morning open
    expect(opdOpenState(DEFAULT_SHIFT_TIMINGS, new Date('2026-12-23T05:00:00Z')))
      .toEqual({ closed: false, nextOpening: null });
    // 14:30 IST, between shifts
    expect(opdOpenState(DEFAULT_SHIFT_TIMINGS, new Date('2026-12-23T09:00:00Z')))
      .toEqual({ closed: true, nextOpening: { dayOffset: 0, shift: 'Evening', time: '5:30 PM' } });
    // 21:30 IST, after evening
    expect(opdOpenState(DEFAULT_SHIFT_TIMINGS, new Date('2026-12-23T16:00:00Z')))
      .toEqual({ closed: true, nextOpening: { dayOffset: 1, shift: 'Morning', time: '9:30 AM' } });
    // Evening disabled: 14:30 IST => tomorrow morning
    const morningOnly = { Morning: DEFAULT_SHIFT_TIMINGS.Morning, Evening: { ...DEFAULT_SHIFT_TIMINGS.Evening, enabled: false } };
    expect(opdOpenState(morningOnly, new Date('2026-12-23T09:00:00Z')).nextOpening)
      .toEqual({ dayOffset: 1, shift: 'Morning', time: '9:30 AM' });
    // No enabled shift: closed, no next opening to promise
    const none = { Morning: { ...DEFAULT_SHIFT_TIMINGS.Morning, enabled: false }, Evening: { ...DEFAULT_SHIFT_TIMINGS.Evening, enabled: false } };
    expect(opdOpenState(none, new Date('2026-12-23T05:00:00Z'))).toEqual({ closed: true, nextOpening: null });
  });

  it('closed view only when nothing serving AND nobody waiting', () => {
    const before = { closed: true, nextOpening: { dayOffset: 0 as const, shift: 'Morning' as const, time: '9:30 AM' } };
    const after = { closed: true, nextOpening: { dayOffset: 1 as const, shift: 'Morning' as const, time: '9:30 AM' } };
    expect(isTrackClosedView(before, null, 3)).toBe(false); // waiting wins over clock
    expect(isTrackClosedView(before, 1, 0)).toBe(false); // serving wins over clock
    expect(isTrackClosedView(before, null, 0)).toBe(true);
    expect(isTrackClosedView(after, null, 0)).toBe(true);
    expect(isTrackClosedView(after, 2, 3)).toBe(false); // doctor finishing up
    expect(isTrackClosedView({ closed: false, nextOpening: null }, null, 0)).toBe(false);
    expect(isTrackClosedView(undefined, null, 0)).toBe(false);
  });

  it('no Your Turn / 0 wait on break, paused, away, out or closed', () => {
    for (const state of ['break', 'paused', 'away', 'out']) {
      expect(trackWaitSuppressed(state, false)).toBe(true);
    }
    expect(trackWaitSuppressed('in', true)).toBe(true);
    expect(trackWaitSuppressed('in', false)).toBe(false);
    expect(trackWaitSuppressed(undefined, false)).toBe(false);

    const page = read('src/app/(shell)/track/[slug]/page.tsx');
    // Badge: suppressed state wins over Your Turn / You Are Next
    expect(page.indexOf('waitSuppressed\n                ? activity')).toBeGreaterThan(-1);
    expect(page.indexOf('waitSuppressed\n                ? activity')).toBeLessThan(page.indexOf('t.yourTurnNow'));
    // Est. wait is an em dash, never ~0m, while suppressed
    expect(page).toContain("waitSuppressed || tokenView.state === 'not-found'");
    // Hero: closed, then doctor-away/break, only then Now Serving
    expect(page.indexOf("kind: 'closed'")).toBeLessThan(page.indexOf("kind: 'away'"));
    expect(page.indexOf("kind: 'away'")).toBeLessThan(page.indexOf("kind: 'serving'"));
    expect(page).toContain('t.clinicClosed');
    expect(page).toContain('nextOpeningLabel');
  });

  it('closed/next-opening strings exist in all 6 languages', () => {
    for (const t of Object.values(TRACK_STRINGS)) {
      expect(t.clinicClosed.length).toBeGreaterThan(0);
      expect(t.opensToday('9:30 AM')).toContain('9:30 AM');
      expect(t.opensTomorrow('9:30 AM')).toContain('9:30 AM');
    }
    expect(TRACK_STRINGS.en.clinicClosed).toBe('Clinic is closed');
    expect(TRACK_STRINGS.en.opensTomorrow('9:30 AM')).toBe('Next opening: Tomorrow 9:30 AM');
  });
});

describe('10: privacy/terms list real stored health data', () => {
  it('both pages name blood group, allergies, age, gender and MRN', () => {
    for (const f of ['src/app/privacy/page.tsx', 'src/app/terms/page.tsx']) {
      const page = read(f).toLowerCase();
      for (const field of ['blood group', 'allergies', 'age', 'gender', 'mrn', 'medical record number']) {
        expect(page, `${f} missing ${field}`).toContain(field);
      }
    }
  });

  it('terms no longer claims it is not a medical record system outright', () => {
    const terms = read('src/app/terms/page.tsx');
    expect(terms).not.toContain('It is not a medical record system');
    expect(terms).toContain('not a full medical or clinical record system');
    expect(terms).toContain('does store limited patient details');
    const privacy = read('src/app/privacy/page.tsx');
    expect(privacy).toContain('public tracking page shows only token status');
  });
});

describe('18: WhatsApp thank you for visiting, exactly 4 lines', () => {
  const base = { clinicName: 'Sharma Clinic', patientName: 'Aarav', tokenNumber: 10, trackLink: 'https://x.example/track/sharma?token=10' };
  it('welcome message is exactly the 4 visiting lines', () => {
    expect(welcomeMessage(base).split('\n')).toEqual([
      'Thank you for visiting Sharma Clinic',
      'Name: Aarav',
      'Token: #010',
      'Link: https://x.example/track/sharma?token=10',
    ]);
  });
  it('reminder stays 4 lines and does not repeat the thank-you', () => {
    const m = reminderMessage({ ...base, context: 'waiting' });
    expect(m.split('\n')).toHaveLength(4);
    expect(m).not.toContain('Thank you for visiting');
  });
});
