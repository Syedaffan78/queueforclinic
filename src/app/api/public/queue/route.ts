import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { computeAvgMins, doctorActivityLabel, doctorStateBanner, effectiveDoctorState, formatBookedAt, isClinicPaused, isExpiredTrackDate, normalizeDoctorStatusOptions, opdOpenState, todayKey, type ShiftTimingsMap } from '@/lib/domain';
import { apiError } from '@/lib/http';
import { withDbRetry } from '@/lib/db-retry';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  // In-memory limit (no DB write per 2s patient poll): 600/min/IP
  // (~20 patient pages on one clinic wifi at 30 checks/min each).
  // Per-instance on serverless; still stops single-instance hammering.
  const rl = checkRateLimit(`public-queue:${getClientIp(req.headers)}`, 600, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'X-RateLimit-Limit': '600',
          'X-RateLimit-Remaining': String(rl.remaining),
        },
      }
    );
  }
  try {
    const slug = req.nextUrl.searchParams.get('slug') || '';
    const doctorIdParam = req.nextUrl.searchParams.get('doctorId') || '';
    const shiftParam = req.nextUrl.searchParams.get('shift') || 'Morning';
    const shift = shiftParam === 'Evening' ? 'Evening' : 'Morning';

    const clinic = await withDbRetry(() => db.clinic.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        tagline: true,
        address: true,
        logoUrl: true,
        brandColor: true,
        phone: true,
        opdHours: true,
        shiftTimings: true,
        timezone: true,
        status: true,
        renewsAt: true,
        graceDays: true,
        opdBookingOpen: true,
        doctorStatusOptions: true,
      },
    }));
    if (!clinic) return NextResponse.json({ error: 'Clinic queue unavailable', unavailableReason: 'unknown' }, { status: 404 });
    const doctorStatusOptions = normalizeDoctorStatusOptions(clinic.doctorStatusOptions);
    const publicClinic = { slug: clinic.slug, name: clinic.name, phone: clinic.phone, opdHours: clinic.opdHours, logoUrl: clinic.logoUrl ? `/api/public/clinic-logo?slug=${encodeURIComponent(clinic.slug)}` : '', brandColor: clinic.brandColor, doctorStatusOptions };
    const opdState = opdOpenState(clinic.shiftTimings as Partial<ShiftTimingsMap> | null, new Date(), clinic.timezone);
    // Old/future/hand-typed dt = expired link: 410 expired view, never
    // today's board and never that day's tokens. Missing dt = today (legacy).
    const rawDt = req.nextUrl.searchParams.get('dt') || '';
    if (isExpiredTrackDate(rawDt, todayKey(clinic.timezone))) {
      return NextResponse.json({
        error: 'This link has expired.', expired: true, unavailableReason: 'expired',
        clinic: publicClinic,
        doctors: [], activeDoctor: null, doctorStatusOptions, dateKey: rawDt, shift, opdState,
        servingToken: null, waitingCount: 0, holdCount: 0, seenToday: 0, avgWaitMin: 0, bookedAt: null, tokens: [],
      }, { status: 410 });
    }
    if (isClinicPaused(clinic)) {
      return NextResponse.json({
        clinicPaused: true, unavailableReason: 'paused',
        clinic: publicClinic,
        doctors: [], activeDoctor: null, doctorStatusOptions, dateKey: todayKey(clinic.timezone), shift, opdState,
        servingToken: null, waitingCount: 0, holdCount: 0, seenToday: 0, avgWaitMin: 0, bookedAt: null, tokens: [],
      });
    }

    const dateKey = todayKey(clinic.timezone);
    // Parallel: doctors and tokens (when doctor known) in one round-trip batch
    const [doctors, prefetchedTokens] = await Promise.all([
      db.doctor.findMany({
        where: { clinicId: clinic.id, isActive: true },
        select: { id: true, name: true, specialty: true, consultationFee: true, defaultMins: true, doctorState: true, doctorStateDateKey: true, shifts: true },
        orderBy: { createdAt: 'asc' },
      }),
      doctorIdParam
        ? db.queueToken.findMany({
            where: { clinicId: clinic.id, doctorId: doctorIdParam, dateKey, shift },
            orderBy: { tokenNumber: 'asc' },
            select: { tokenNumber: true, status: true, calledAt: true, doneAt: true, createdAt: true },
          })
        : Promise.resolve(null),
    ]);
    const doctorsToday = doctors.map(({ doctorStateDateKey, ...d }) => ({ ...d, doctorState: effectiveDoctorState(d.doctorState, doctorStateDateKey, dateKey) }));
    const activeDoctor = doctorsToday.find((d) => d.id === doctorIdParam) ?? doctorsToday[0] ?? null;
    const tokens = prefetchedTokens && activeDoctor?.id === doctorIdParam
      ? prefetchedTokens
      : activeDoctor
        ? await db.queueToken.findMany({
            where: { clinicId: clinic.id, doctorId: activeDoctor.id, dateKey, shift },
            orderBy: { tokenNumber: 'asc' },
            select: { tokenNumber: true, status: true, calledAt: true, doneAt: true, createdAt: true },
          })
        : [];

    const serving = tokens.find((t) => t.status === 'SERVING');
    const waitingCount = tokens.filter((t) => t.status === 'WAITING').length;
    const holdCount = tokens.filter((t) => t.status === 'SKIPPED').length;
    const seenToday = tokens.filter((t) => t.status === 'DONE').length;
    const avgWaitMin = computeAvgMins(tokens, activeDoctor?.defaultMins ?? 10);

    return NextResponse.json({
      clinic: {
        slug: clinic.slug,
        name: clinic.name,
        tagline: clinic.tagline,
        address: clinic.address,
        logoUrl: clinic.logoUrl ? `/api/public/clinic-logo?slug=${encodeURIComponent(clinic.slug)}` : '',
        brandColor: clinic.brandColor,
        phone: clinic.phone,
        opdHours: clinic.opdHours,
        shiftTimings: clinic.shiftTimings,
        opdBookingOpen: clinic.opdBookingOpen,
        doctorStatusOptions,
      },
      doctorStatusOptions,
      doctors: doctorsToday,
      // Patient track label/banner in plain words (custom clinic label for
      // ward/not-started included); banner is null when the doctor is in OPD.
      activeDoctor: activeDoctor
        ? {
            ...activeDoctor,
            doctorStatusLabel: doctorActivityLabel(activeDoctor.doctorState, doctorStatusOptions),
            doctorStatusBanner: doctorStateBanner(activeDoctor.doctorState, activeDoctor.name, doctorStatusOptions),
          }
        : null,
      dateKey,
      shift,
      opdState,
      servingToken: serving?.tokenNumber ?? null,
      waitingCount,
      holdCount,
      seenToday,
      avgWaitMin,
      bookedAt: (() => { const mine = tokens.find((t) => t.tokenNumber === Number(req.nextUrl.searchParams.get('token') || 0)); return mine ? formatBookedAt(mine.createdAt, clinic.timezone) : null; })(),
      tokens: tokens.map((t) => ({ t: t.tokenNumber, s: t.status })),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST() {
  return NextResponse.json(
    { error: 'Patient self-booking is disabled. Tokens are issued by reception only.' },
    { status: 410 }
  );
}
