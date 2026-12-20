import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { assertSeedAllowed } from '../src/lib/seed-guard';

const prisma = new PrismaClient();

/**
 * Seeds only the platform super admin.
 *
 * Demo clinics were removed on purpose: a stray seed run against the live
 * database recreated them after cleanup. Clinics are created manually
 * through Super Admin only.
 *
 * Production is refused unless explicitly allowed:
 *   npm run db:seed -- --allow-production-seed
 *   ALLOW_PRODUCTION_SEED=1 npm run db:seed
 */
async function main() {
  assertSeedAllowed(process.env, process.argv.slice(2));

  if (!process.env.SEED_PASSWORD) {
    console.warn('SEED_PASSWORD not set; skipping seed (no default password).');
    return;
  }

  const superHash = await bcrypt.hash(process.env.SEED_PASSWORD, 10);
  await prisma.user.upsert({
    where: { email: 'superadmin@queueflow.hms' },
    update: { passwordHash: superHash },
    create: {
      email: 'superadmin@queueflow.hms',
      name: 'Platform Super Admin',
      passwordHash: superHash,
      role: 'SUPER_ADMIN',
      clinicId: null,
    },
  });

  console.log('Seeded QueueForClinic super admin only. No demo clinics created.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
