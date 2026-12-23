import { createHash, timingSafeEqual } from 'crypto';

/**
 * Read-only clinic sync for the Clinic Leads Tracker.
 * Secret lives server-side only (Vercel env LEADS_SYNC_SECRET, min 32 chars).
 * Response exposes name/slug/plan/status/renewal only — never patient,
 * phone, email, password or revenue data.
 */
export const LEADS_SYNC_RATE_LIMIT = 30; // per minute per IP
export const LEADS_SYNC_RATE_WINDOW_MS = 60_000;

export function isLeadsSyncAuthorized(
  authHeader: string | null,
  secret: string | undefined
): boolean {
  if (!secret || secret.length < 32) return false; // fail closed
  if (!authHeader?.startsWith('Bearer ')) return false;
  const presented = authHeader.slice('Bearer '.length).trim();
  if (!presented) return false;
  // Hash both sides so timingSafeEqual always compares equal lengths.
  const a = createHash('sha256').update(presented).digest();
  const b = createHash('sha256').update(secret).digest();
  return timingSafeEqual(a, b);
}

export interface LeadsSyncClinicRow {
  name: string;
  slug: string;
  plan: string;
  status: string;
  renewsAt: Date;
}

export function toLeadsSyncClinic(row: LeadsSyncClinicRow) {
  return {
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    status: row.status === 'ACTIVE' ? 'active' : 'paused',
    renewsAt: row.renewsAt.toISOString(),
  };
}
