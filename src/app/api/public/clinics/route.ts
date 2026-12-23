import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isClinicPaused } from '@/lib/domain';
import { apiError } from '@/lib/http';
import { withDbRetry } from '@/lib/db-retry';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  // In-memory limit (no DB write per request): 60/min/IP, per-instance.
  const rl = checkRateLimit(`public-clinics:${getClientIp(req.headers)}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'X-RateLimit-Limit': '60',
          'X-RateLimit-Remaining': String(rl.remaining),
        },
      }
    );
  }
  try {
    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    const clinics = await withDbRetry(() => db.clinic.findMany({
      where: {
        status: 'ACTIVE',
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { slug: { contains: q, mode: 'insensitive' } },
                { address: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        slug: true,
        name: true,
        tagline: true,
        address: true,
        logoUrl: true,
        opdHours: true,
        status: true,
        renewsAt: true,
        graceDays: true,
      },
    }));

    const activeClinics = clinics
      .filter((c) => !isClinicPaused(c))
      .map(({ slug, name, tagline, address, logoUrl, opdHours }) => ({
        slug,
        name,
        tagline,
        address,
        logoUrl: logoUrl ? `/api/public/clinic-logo?slug=${encodeURIComponent(slug)}` : '',
        opdHours,
      }));

    return NextResponse.json({ clinics: activeClinics });
  } catch (err) {
    return apiError(err);
  }
}
