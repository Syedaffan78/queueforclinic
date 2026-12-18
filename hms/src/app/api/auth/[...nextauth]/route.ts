import { NextRequest, NextResponse } from 'next/server';
import { handlers } from '@/lib/auth';
import { checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';

export const GET = handlers.GET;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = await checkSharedRateLimit(`auth:${ip}`, 25, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }
  return handlers.POST(req);
}
