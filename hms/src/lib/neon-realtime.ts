import { createRealtime, rawSql } from '@neon/realtime/server';

export interface QueueLiveRow {
  id: string;
  tokenNumber: number;
  status: string;
  doctorState: string;
}

export function neonRealtimeConfig(env: NodeJS.ProcessEnv = process.env) {
  const secret = env.NEON_REALTIME_SECRET?.trim();
  const url = env.NEXT_PUBLIC_NEON_REALTIME_URL?.trim() || env.NEON_REALTIME_URL?.trim();
  const databaseUrl = env.DATABASE_URL_DATABASE_URL || env.DATABASE_URL || '';
  let db = env.NEON_REALTIME_DB?.trim() || '';
  if (!db && databaseUrl) {
    try { db = new URL(databaseUrl).pathname.replace(/^\//, ''); } catch { db = ''; }
  }
  return secret && url && db ? { secret, url, db } : null;
}

export function queueLiveQuery(clinicId: string, doctorId: string, dateKey: string, shift: string) {
  return rawSql<QueueLiveRow>(
    `SELECT q.id AS id, q."tokenNumber" AS "tokenNumber", q.status::text AS status, d."doctorState" AS "doctorState"
     FROM "QueueToken" q JOIN "Doctor" d ON d.id = q."doctorId"
     WHERE q."clinicId" = $1 AND q."doctorId" = $2 AND q."dateKey" = $3 AND q.shift = $4
     ORDER BY q."tokenNumber" ASC LIMIT 500`,
    [clinicId, doctorId, dateKey, shift],
  );
}

export async function sealQueueLiveQuery(clinicId: string, doctorId: string, dateKey: string, shift: string) {
  const config = neonRealtimeConfig();
  if (!config) return null;
  const realtime = createRealtime({ secret: config.secret, db: config.db });
  return { url: config.url, sealed: await realtime.seal({ query: queueLiveQuery(clinicId, doctorId, dateKey, shift) }) };
}
