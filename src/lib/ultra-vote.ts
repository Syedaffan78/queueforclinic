import { createHash } from 'crypto';
import { db } from '@/lib/db';

/**
 * Browser vote token: random value the landing page generates once and
 * keeps in localStorage. UUID / hex only, so the endpoint cannot be fed
 * arbitrary strings. No phone number is collected.
 */
export function normalizeBrowserToken(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const token = input.trim().toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token) ||
    /^[0-9a-f]{32,64}$/.test(token)
    ? token
    : null;
}

/** Token is never stored raw: salted hash only, unique per browser. */
export function hashVoteToken(token: string): string {
  const salt = process.env.AUTH_SECRET || process.env.INVOICE_SIGNING_SECRET || 'queueforclinic-ultra-vote';
  return createHash('sha256').update(`${salt}:browser:${token}`).digest('hex');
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

/**
 * One vote per browser: duplicate insert is ignored, count does not move.
 * Existing votes stay in the same table/column, so the live count is kept.
 */
export async function castUltraVote(token: string): Promise<{ count: number; alreadyVoted: boolean }> {
  await ensureVoteTable();
  const inserted = await db.$executeRaw`
    INSERT INTO "UltraVote" ("phoneHash") VALUES (${hashVoteToken(token)})
    ON CONFLICT ("phoneHash") DO NOTHING`;
  return { count: await getUltraVoteCount(), alreadyVoted: inserted === 0 };
}
