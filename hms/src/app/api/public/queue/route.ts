import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { computeAvgMins, formatBookedAt, freshTrackDate, isClinicPaused, isCloudApiEnabled, isPaymentEnabled, isValidPhone10, todayKey } from '@/lib/domain';
import { apiError } from '@/lib/http';
import { withDbRetry } from '@/lib/db-retry';

export async function GET(req: NextRequest) {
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
        upiId: true,
        opdHours: true,
        shiftTimings: true,
        timezone: true,
        status: true,
        renewsAt: true,
        graceDays: true,
        opdBookingOpen: true,
        plan: true,
        paymentGatewayEnabled: true,
        whatsappCloudApiEnabled: true,
      },
    }));
    if (!clinic || isClinicPaused(clinic)) {
      return NextResponse.json({ error: 'Clinic queue unavailable' }, { status: 404 });
    }

    // Public board is today-only: past/future dt never enumerates history.
    const dateKey = freshTrackDate(req.nextUrl.searchParams.get('dt') || '', todayKey(clinic.timezone));
    // Parallel: doctors and tokens (when doctor known) in one round-trip batch
    const [doctors, prefetchedTokens] = await Promise.all([
      db.doctor.findMany({
        where: { clinicId: clinic.id, isActive: true },
        select: { id: true, name: true, specialty: true, consultationFee: true, defaultMins: true, doctorState: true, shifts: true },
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
    const activeDoctor = doctors.find((d) => d.id === doctorIdParam) ?? doctors[0] ?? null;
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
    const seenToday = tokens.filter((t) => t.status === 'DONE').length;
    const avgWaitMin = computeAvgMins(tokens, activeDoctor?.defaultMins ?? 10);

    return NextResponse.json({
      clinic: {
        slug: clinic.slug,
        name: clinic.name,
        tagline: clinic.tagline,
        address: clinic.address,
        logoUrl: clinic.logoUrl,
        brandColor: clinic.brandColor,
        phone: clinic.phone,
        upiId: clinic.upiId,
        opdHours: clinic.opdHours,
        shiftTimings: clinic.shiftTimings,
        opdBookingOpen: clinic.opdBookingOpen,
        plan: clinic.plan,
        paymentEnabled: isPaymentEnabled(clinic),
        messagingMode: isCloudApiEnabled(clinic) ? 'CLOUD_API' : 'WA_ME',
      },
      doctors,
      activeDoctor,
      dateKey,
      shift,
      servingToken: serving?.tokenNumber ?? null,
      waitingCount,
      seenToday,
      avgWaitMin,
      paymentTestMode: process.env.PAYMENT_TEST_MODE === 'true',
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
