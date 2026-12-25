// Backup restore for files from scripts/backup-export.mjs.
// Usage: node scripts/backup-restore.mjs <file> [--dry-run]   (default: dry-run, no DB touched)
//        [BACKUP_PASSPHRASE=...] node scripts/backup-restore.mjs <file> --yes
// --yes imports ONLY into a completely empty DB (refuses if any table has rows),
// in one transaction, FK-safe order. DB env: DATABASE_URL_DATABASE_URL +
// DATABASE_URL_UNPOOLED (see prisma/schema.prisma). Test on a copy DB first.
import { readFileSync } from 'fs';
import { createHash, scryptSync, createDecipheriv } from 'crypto';

const models = ['clinic','clinicModule','user','rolePermission','userPermission','doctor','patient','queueToken','invoice','invoiceSequence','subscriptionInvoice','auditLog','paymentIntent','webhookEvent','rateLimitBucket','passwordResetCode','ultraVote'];
const rawTables = {
  ClinicAdminPin: 'CREATE TABLE IF NOT EXISTS "ClinicAdminPin" ("clinicId" TEXT PRIMARY KEY, "pinHash" TEXT NOT NULL, "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())',
  ClinicAdminPinCode: 'CREATE TABLE IF NOT EXISTS "ClinicAdminPinCode" ("clinicId" TEXT PRIMARY KEY, "codeHash" TEXT NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0, "expiresAt" TIMESTAMPTZ NOT NULL)',
};

const file = process.argv[2];
const yes = process.argv.includes('--yes');
if (!file || file.startsWith('--')) { console.error('Usage: node scripts/backup-restore.mjs <file> [--dry-run|--yes]'); process.exit(1); }

let doc = JSON.parse(readFileSync(file, 'utf8'));
if (doc.encrypted) {
  const pass = process.env.BACKUP_PASSPHRASE;
  if (!pass) { console.error('Encrypted backup: set BACKUP_PASSPHRASE'); process.exit(1); }
  const decipher = createDecipheriv('aes-256-gcm',
    scryptSync(pass, Buffer.from(doc.salt, 'base64'), 32), Buffer.from(doc.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(doc.tag, 'base64'));
  try { doc = JSON.parse(Buffer.concat([decipher.update(Buffer.from(doc.data, 'base64')), decipher.final()]).toString('utf8')); }
  catch { console.error('Decrypt failed: wrong BACKUP_PASSPHRASE or corrupt file'); process.exit(1); }
}
if (!doc.meta?.sha256 || !doc.data) { console.error('Not a backup file (missing meta.sha256/data)'); process.exit(1); }
const sha256 = createHash('sha256').update(JSON.stringify(doc.data)).digest('hex');
if (sha256 !== doc.meta.sha256) { console.error(`Checksum MISMATCH: file ${doc.meta.sha256} vs computed ${sha256} — refusing`); process.exit(1); }
console.log('Checksum OK, createdAt', doc.meta.createdAt);
for (const k of [...models, ...Object.keys(rawTables)])
  console.log(k, Array.isArray(doc.data[k]) ? doc.data[k].length : '(missing, treated as 0)');

if (!yes) { console.log('Dry-run only (no DB touched). Re-run with --yes to import into an EMPTY database.'); process.exit(0); }

// Revive ISO date strings (top-level fields only; nested Json stays as-is).
const revive = rows => (rows || []).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) =>
  [k, typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(v) ? new Date(v) : v])));

const { PrismaClient } = await import('@prisma/client');
const db = new PrismaClient();
try {
  await db.$transaction(async tx => {
    for (const m of models)
      if (await tx[m].count()) throw new Error(`Refusing: target table ${m} is not empty`);
    for (const t of Object.keys(rawTables)) {
      const exists = await tx.$queryRawUnsafe(
        `SELECT 1 AS x FROM information_schema.tables WHERE table_name = $1`, t);
      if (exists.length && (await tx.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "${t}"`))[0].n)
        throw new Error(`Refusing: target table ${t} is not empty`);
    }
    for (const m of models) {
      const rows = revive(doc.data[m]);
      if (rows.length) { await tx[m].createMany({ data: rows }); console.log('imported', m, rows.length); }
    }
    for (const [t, ddl] of Object.entries(rawTables)) {
      await tx.$executeRawUnsafe(ddl);
      for (const row of revive(doc.data[t])) {
        const cols = Object.keys(row);
        if (!cols.every(c => /^[A-Za-z][A-Za-z0-9]*$/.test(c))) throw new Error(`Bad column name in ${t}`);
        await tx.$executeRawUnsafe(
          `INSERT INTO "${t}" (${cols.map(c => `"${c}"`).join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')})`,
          ...cols.map(c => row[c]));
      }
      console.log('imported', t, (doc.data[t] || []).length);
    }
  }, { maxWait: 10000, timeout: 120000 });
  console.log('Restore complete.');
} finally { await db.$disconnect(); }
