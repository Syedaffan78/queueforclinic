// Backup export: dumps ALL tables (incl. raw PIN tables) to JSON via Prisma.
// DB env (see prisma/schema.prisma): DATABASE_URL_DATABASE_URL (pooled) +
// DATABASE_URL_UNPOOLED (direct). Prisma reads them; nothing to pass here.
// Usage: [BACKUP_PASSPHRASE=...] node scripts/backup-export.mjs [outfile]
// With BACKUP_PASSPHRASE the file is AES-256-GCM encrypted (.enc.json).
// Without it the file is PLAINTEXT and contains password/PIN hashes + patient
// PII — keep it off git (gitignored) and somewhere private.
// Restore: node scripts/backup-restore.mjs <file> [--dry-run|--yes]
import { PrismaClient } from '@prisma/client';
import { writeFileSync, chmodSync } from 'fs';
import { createHash, randomBytes, scryptSync, createCipheriv } from 'crypto';

// FK-safe order (parents first); restore inserts in this same order.
const models = ['clinic','clinicModule','user','rolePermission','userPermission','doctor','patient','queueToken','invoice','invoiceSequence','subscriptionInvoice','auditLog','paymentIntent','webhookEvent','rateLimitBucket','passwordResetCode','ultraVote'];
const rawTables = ['ClinicAdminPin','ClinicAdminPinCode']; // created outside Prisma (src/lib/admin-pin.ts)

const db = new PrismaClient();
const data = {};
try {
  for (const m of models) { data[m] = await db[m].findMany(); console.log(m, data[m].length); }
  for (const t of rawTables) {
    try { data[t] = await db.$queryRawUnsafe(`SELECT * FROM "${t}"`); }
    catch { data[t] = []; console.warn(`WARN: raw table ${t} missing/unreadable, backed up as empty`); }
    console.log(t, data[t].length);
  }
} finally { await db.$disconnect(); }

const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
const sha256 = createHash('sha256').update(JSON.stringify(data)).digest('hex');
const doc = { meta: { version: 1, createdAt: new Date().toISOString(), counts, sha256 }, data };

const pass = process.env.BACKUP_PASSPHRASE;
let file = process.argv[2] || `backup-${new Date().toISOString().slice(0, 10)}${pass ? '.enc.json' : '.json'}`;
let out;
if (pass) {
  if (!file.endsWith('.enc.json')) file += '.enc.json';
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', scryptSync(pass, salt, 32), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(doc), 'utf8'), cipher.final()]);
  out = JSON.stringify({ encrypted: 'aes-256-gcm', kdf: 'scrypt', salt: salt.toString('base64'),
    iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: enc.toString('base64') }, null, 2);
} else {
  console.warn('WARN: BACKUP_PASSPHRASE not set — writing PLAINTEXT backup with hashes + PII. Set it to encrypt.');
  out = JSON.stringify(doc, null, 2);
}
writeFileSync(file, out, { mode: 0o600 });
chmodSync(file, 0o600); // writeFileSync mode only applies to newly created files
console.log('Wrote', file, pass ? '(encrypted)' : '(plaintext)', 'sha256', sha256);
