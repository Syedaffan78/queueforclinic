// Create or update a Platform SUPER_ADMIN account strictly from CLI (no UI/API path).
// Usage:
//   SUPERADMIN_EMAIL=you@example.com SUPERADMIN_NAME="Your Name" SUPERADMIN_PASSWORD="strong-password" node scripts/create-superadmin.mjs
// In production (NODE_ENV=production or VERCEL_ENV=production), add:
//   --allow-production-seed   (or ALLOW_PRODUCTION_SEED=1)
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const env = process.env;
const argv = process.argv.slice(2);
const isProd = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
const hasOverride = env.ALLOW_PRODUCTION_SEED === '1' || argv.includes('--allow-production-seed');

if (isProd && !hasOverride) {
  console.error(
    'Refusing to create/update SUPER_ADMIN in production. ' +
      'Re-run with --allow-production-seed (or ALLOW_PRODUCTION_SEED=1) if deliberate.'
  );
  process.exit(1);
}

const email = (env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
const name = (env.SUPERADMIN_NAME || 'Platform Super Admin').trim();
const password = env.SUPERADMIN_PASSWORD || '';

if (!email || !email.includes('@')) {
  console.error('Error: set a valid SUPERADMIN_EMAIL.');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Error: SUPERADMIN_PASSWORD must be at least 8 characters.');
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await prisma.user.findUnique({ where: { email }, select: { role: true } });
  if (existing && existing.role !== 'SUPER_ADMIN') {
    console.error(`Error: ${email} already belongs to a ${existing.role} account. Use a unique email.`);
    process.exit(1);
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, isActive: true, role: 'SUPER_ADMIN', clinicId: null },
    create: { email, name, passwordHash, role: 'SUPER_ADMIN', clinicId: null, isActive: true },
    select: { id: true, email: true, name: true, role: true },
  });

  console.log(`SUPER_ADMIN ready: ${user.email} (${user.name}, id=${user.id})`);
} finally {
  await prisma.$disconnect();
}
