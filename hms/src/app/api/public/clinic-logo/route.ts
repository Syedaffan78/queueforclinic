import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { withDbRetry } from '@/lib/db-retry';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug') || '';
  const clinic = await withDbRetry(() => db.clinic.findUnique({ where: { slug }, select: { logoUrl: true } }));
  const logo = clinic?.logoUrl?.trim();
  if (!logo) return new NextResponse(null, { status: 404 });
  const etag = `"${createHash('sha256').update(logo).digest('hex')}"`;
  const headers = { ETag: etag, 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' };
  if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  const m = logo.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,(.+)$/);
  if (m) return new NextResponse(Buffer.from(m[2], 'base64'), { headers: { ...headers, 'Content-Type': m[1] } });
  if (/^https:\/\//.test(logo)) return NextResponse.redirect(logo, { headers });
  return new NextResponse(null, { status: 404 });
}
