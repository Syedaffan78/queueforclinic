import { createHash } from 'crypto';
import { db } from '@/lib/db';

/** Indian mobile: 10 digits starting 6-9. Accepts +91 / 0 prefix and spaces. */
export function normalizeIndianMobile(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Phone is never stored raw: salted hash only, unique per number. */
export function hashVotePhone(phone: string): string {
  const salt = process.env.AUTH_SECRET || process.env.INVOICE_SIGNING_SECRET;
  if (!salt && process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET or INVOICE_SIGNING_SECRET must be configured in production');
  }
  return createHash('sha256').update(`${salt || 'queueforclinic-ultra-vote'}:${phone}`).digest('hex');
}

let tableReady: Promise<void> | null = null;
function ensureVoteTable(): Promise<void> {
  if (!tableReady) {
    tableReady = db
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "UltraVote" ("phoneHash" TEXT PRIMARY KEY, "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())`
      )
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

export async function getUltraVoteCount(): Promise<number> {
  await ensureVoteTable();
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    SELECT COUNT(*)::int AS "count" FROM "UltraVote"`;
  return rows[0]?.count ?? 0;
}

/** One vote per mobile: duplicate insert is ignored, count does not move. */
export async function castUltraVote(phone: string): Promise<{ count: number; alreadyVoted: boolean }> {
  await ensureVoteTable();
  const inserted = await db.$executeRaw`
    INSERT INTO "UltraVote" ("phoneHash") VALUES (${hashVotePhone(phone)})
    ON CONFLICT ("phoneHash") DO NOTHING`;
  return { count: await getUltraVoteCount(), alreadyVoted: inserted === 0 };
}
