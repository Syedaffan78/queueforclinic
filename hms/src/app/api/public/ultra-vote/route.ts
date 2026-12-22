import { NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/lib/http';
import { withDbRetry } from '@/lib/db-retry';
import { checkRateLimit, checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';
import { castUltraVote, getUltraVoteCount, normalizeBrowserToken } from '@/lib/ultra-vote';

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`ultra-vote-get:${getClientIp(req.headers)}`, 120, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }
  try {
    const count = await withDbRetry(() => getUltraVoteCount());
    return NextResponse.json({ count }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  const rl = await checkSharedRateLimit(`ultra-vote-post:${getClientIp(req.headers)}`, 10, 3_600_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many votes from this connection. Please try later.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }
  try {
    const body = await req.json().catch(() => null);
    const token = normalizeBrowserToken(body?.token);
    if (!token) {
      return NextResponse.json({ error: 'Vote could not be recorded. Please refresh and try again.' }, { status: 400 });
    }
    const result = await withDbRetry(() => castUltraVote(token));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return apiError(err);
  }
}
