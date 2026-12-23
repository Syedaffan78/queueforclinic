// Backup drill: proves the backup FORMAT + CRYPTO + CHECKSUM path end to end
// WITHOUT touching any database.
//   1. Builds a synthetic backup doc (all 14 Prisma models + 2 raw tables,
//      fake rows only — no real data, no DB connection).
//   2. Encrypts it AES-256-GCM/scrypt, byte-for-byte the same envelope as
//      scripts/backup-export.mjs, and writes it to a temp file (mode 600).
//   3. Runs the REAL restore script in --dry-run mode against it
//      (decrypt + checksum verify + per-table counts; no DB touched).
//   4. Tamper tests must REFUSE: flipped ciphertext byte (GCM auth),
//      altered row with stale checksum (sha256), and wrong passphrase.
// What this does NOT prove: live import into Postgres. That still needs
// `node scripts/backup-restore.mjs <real-backup> --yes` against an EMPTY
// copy database (never prod) — see backup-restore.mjs header.
// Usage: node scripts/backup-drill.mjs   (or: npm run backup:drill)
// Exit code 0 = all checks passed, 1 = a check failed.
import { spawnSync } from 'child_process';
import { createHash, randomBytes, scryptSync, createCipheriv } from 'crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';

// Must match scripts/backup-export.mjs / backup-restore.mjs (checked below).
const models = ['clinic','clinicModule','user','rolePermission','userPermission','doctor','patient','queueToken','invoice','auditLog','paymentIntent','webhookEvent','rateLimitBucket','passwordResetCode','ultraVote'];
const rawTables = ['ClinicAdminPin','ClinicAdminPinCode'];
const tables = [...models, ...rawTables];

const pass = process.env.BACKUP_PASSPHRASE || 'drill-only-passphrase-not-a-real-secret';
const restoreScript = fileURLToPath(new URL('./backup-restore.mjs', import.meta.url));
const exportScript = fileURLToPath(new URL('./backup-export.mjs', import.meta.url));

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

// Guard against model-list drift between drill and the real export script.
const exportSrc = readFileSync(exportScript, 'utf8');
const listIn = (src, varName) => {
  const m = src.match(new RegExp(`const ${varName} = \\[([^\\]]+)\\]`));
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : null;
};
check(`model list matches backup-export.mjs (${models.length} models)`,
  JSON.stringify(listIn(exportSrc, 'models')) === JSON.stringify(models));
check('raw table list matches backup-export.mjs (2 tables)',
  JSON.stringify(listIn(exportSrc, 'rawTables')) === JSON.stringify(rawTables));

// Synthetic rows: ISO date strings, like Prisma rows after JSON.stringify.
const now = new Date().toISOString();
const fakeRow = (table, i) => table === 'ClinicAdminPin'
  ? { clinicId: `drill-clinic-${i}`, pinHash: 'drill-fake-hash', updatedAt: now }
  : table === 'ClinicAdminPinCode'
    ? { clinicId: `drill-clinic-${i}`, codeHash: 'drill-fake-hash', attempts: 0, expiresAt: now }
    : { id: `drill-${table}-${i}`, clinicId: 'drill-clinic-1', createdAt: now, updatedAt: now, note: 'synthetic drill row, not real data' };
const data = Object.fromEntries(tables.map((t) => [t, [fakeRow(t, 1), fakeRow(t, 2)]]));
const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
const sha256 = createHash('sha256').update(JSON.stringify(data)).digest('hex');
const doc = { meta: { version: 1, createdAt: now, counts, sha256 }, data };
console.log(`Synthetic backup: ${tables.length} tables, ${Object.values(counts).reduce((a, b) => a + b, 0)} fake rows, sha256 ${sha256}`);

// Same envelope as backup-export.mjs with BACKUP_PASSPHRASE set.
const encrypt = (docObj) => {
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', scryptSync(pass, salt, 32), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(docObj), 'utf8'), cipher.final()]);
  return JSON.stringify({ encrypted: 'aes-256-gcm', kdf: 'scrypt', salt: salt.toString('base64'),
    iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: enc.toString('base64') }, null, 2);
};

const dir = mkdtempSync(join(tmpdir(), 'qfc-backup-drill-'));
const writeTemp = (name, contents) => {
  const file = join(dir, name);
  writeFileSync(file, contents, { mode: 0o600 });
  chmodSync(file, 0o600);
  return file;
};
const runRestoreDryRun = (file, passphrase = pass) => spawnSync(
  process.execPath, [restoreScript, file, '--dry-run'],
  { encoding: 'utf8', env: { ...process.env, BACKUP_PASSPHRASE: passphrase } });

try {
  // 1) Happy path: real restore script decrypts + verifies checksum.
  const goodFile = writeTemp('drill-backup.enc.json', encrypt(doc));
  const good = runRestoreDryRun(goodFile);
  console.log('--- backup-restore.mjs --dry-run output ---');
  process.stdout.write(good.stdout || '');
  if (good.stderr) process.stderr.write(good.stderr);
  console.log('--------------------------------------------');
  check('restore dry-run accepts drill backup (exit 0)', good.status === 0, `exit ${good.status}`);
  check('restore dry-run reports Checksum OK', (good.stdout || '').includes('Checksum OK'));
  check('restore dry-run lists all 16 tables with counts',
    tables.every((t) => new RegExp(`^${t} 2$`, 'm').test(good.stdout || '')));

  // 2) Tamper: flip one ciphertext character -> GCM auth must refuse.
  const env1 = JSON.parse(encrypt(doc));
  env1.data = (env1.data[0] === 'A' ? 'B' : 'A') + env1.data.slice(1);
  const tamperedCipher = runRestoreDryRun(writeTemp('drill-tampered-cipher.enc.json', JSON.stringify(env1, null, 2)));
  check('tampered ciphertext refused', tamperedCipher.status !== 0,
    `exit ${tamperedCipher.status}: ${(tamperedCipher.stderr || '').trim().split('\n')[0]}`);

  // 3) Tamper: alter a row, re-encrypt, keep stale sha256 -> checksum must refuse.
  const altered = JSON.parse(JSON.stringify(doc));
  altered.data.clinic[0].note = 'tampered row';
  const tamperedDoc = runRestoreDryRun(writeTemp('drill-tampered-doc.enc.json', encrypt(altered)));
  check('altered row with stale checksum refused',
    tamperedDoc.status !== 0 && (tamperedDoc.stderr || '').includes('Checksum MISMATCH'),
    `exit ${tamperedDoc.status}: ${(tamperedDoc.stderr || '').trim().split('\n')[0]}`);

  // 4) Wrong passphrase must refuse.
  const wrongPass = runRestoreDryRun(goodFile, 'wrong-drill-passphrase');
  check('wrong passphrase refused', wrongPass.status !== 0, `exit ${wrongPass.status}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(failures === 0
  ? 'DRILL PASSED: format/crypto/checksum proven. Live DB import NOT proven (needs --yes into an empty copy DB).'
  : `DRILL FAILED: ${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
