import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';
import {
  LEADS_SYNC_RATE_LIMIT,
  LEADS_SYNC_RATE_WINDOW_MS,
  isLeadsSyncAuthorized,
  toLeadsSyncClinic,
} from '@/lib/leads-sync';

export const dynamic = 'force-dynamic';

/**
 * GET /api/leads-sync/clinics
 * Read-only clinic list for the Clinic Leads Tracker (server-to-server).
 * Auth: Authorization: Bearer <LEADS_SYNC_SECRET> (Vercel env, server-only).
 * Returns name/slug/plan/status/renewal only. No patient/phone/email/revenue.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = await checkSharedRateLimit(
    `leads-sync:${ip}`,
    LEADS_SYNC_RATE_LIMIT,
    LEADS_SYNC_RATE_WINDOW_MS
  );
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec), 'Cache-Control': 'no-store' } }
    );
  }

  if (!isLeadsSyncAuthorized(req.headers.get('authorization'), process.env.LEADS_SYNC_SECRET)) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const clinics = await db.clinic.findMany({
    select: { name: true, slug: true, plan: true, status: true, renewsAt: true },
    orderBy: { createdAt: 'asc' },
  });

  // Audit every successful sync (no secret, no clinic data in metadata).
  await db.auditLog
    .create({
      data: {
        action: 'LEADS_SYNC_READ',
        entityType: 'Clinic',
        entityId: 'leads-sync',
        metadata: { count: clinics.length, ip },
      },
    })
    .catch(() => undefined);

  return NextResponse.json(
    { clinics: clinics.map(toLeadsSyncClinic), syncedAt: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
