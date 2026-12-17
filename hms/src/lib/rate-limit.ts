interface Bucket {
  timestamps: number[];
  expiresAt: number;
}

const store = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
let lastSweepAt = 0;

function sweepExpired(now: number) {
  if (now - lastSweepAt < 60_000 && store.size < MAX_BUCKETS) return;
  lastSweepAt = now;
  for (const [k, b] of store) {
    if (b.expiresAt <= now) store.delete(k);
  }
  if (store.size > MAX_BUCKETS) {
    const excess = store.size - MAX_BUCKETS;
    let removed = 0;
    for (const k of store.keys()) {
      store.delete(k);
      if (++removed >= excess) break;
    }
  }
}

/**
 * Extract client IP preferring trusted proxy headers over client-spoofable first XFF hop.
 */
export function getClientIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim() || headers.get('cf-connecting-ip')?.trim();
  if (realIp) return realIp;
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return 'local';
}

/**
 * Bounded in-memory sliding-window rate limiter for public & auth endpoints.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { ok: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  sweepExpired(now);
  const cutoff = now - windowMs;
  const bucket = store.get(key) ?? { timestamps: [], expiresAt: now + windowMs };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
  bucket.expiresAt = now + windowMs;

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return { ok: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);
  return {
    ok: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}
