import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isClinicPaused, todayKey } from '@/lib/domain';
import { sealQueueLiveQuery } from '@/lib/neon-realtime';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const slug = typeof body.slug === 'string' ? body.slug : '';
  const shift = body.shift === 'Evening' ? 'Evening' : 'Morning';
  const clinic = await db.clinic.findUnique({
    where: { slug },
    select: { id: true, status: true, renewsAt: true, graceDays: true, timezone: true },
  });
  if (!clinic || isClinicPaused(clinic)) return NextResponse.json({ error: 'Clinic queue unavailable' }, { status: 404 });
  const doctor = await db.doctor.findFirst({
    where: { clinicId: clinic.id, isActive: true },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!doctor) return NextResponse.json({ error: 'Clinic queue unavailable' }, { status: 404 });
  const rawDt = typeof body.dt === 'string' ? body.dt : '';
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDt) ? rawDt : todayKey(clinic.timezone);
  const result = await sealQueueLiveQuery(clinic.id, doctor.id, dateKey, shift);
  if (!result) return NextResponse.json({ error: 'Realtime not configured' }, { status: 503 });
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
