import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withDbRetry } from '@/lib/db-retry';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`public-logo:${getClientIp(req.headers)}`, 120, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'X-RateLimit-Limit': '120',
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }
  const slug = (req.nextUrl.searchParams.get('slug') || '').trim();
  if (!slug || slug.length > 100) return new NextResponse(null, { status: 404 });
  const clinic = await withDbRetry(() => db.clinic.findUnique({ where: { slug }, select: { logoUrl: true } }));
  const logo = clinic?.logoUrl?.trim();
  if (!logo) return new NextResponse(null, { status: 404 });
  const etag = `"${createHash('sha256').update(logo).digest('hex')}"`;
  const headers: Record<string, string> = {
    ETag: etag,
    'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };
  if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  const m = logo.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,(.+)$/);
  if (m) return new NextResponse(Buffer.from(m[2], 'base64'), { headers: { ...headers, 'Content-Type': m[1] } });
  if (/^https:\/\//.test(logo)) return NextResponse.redirect(logo, { headers });
  return new NextResponse(null, { status: 404 });
}
