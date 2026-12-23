export type SeedEnv = Record<string, string | undefined>;

export const PRODUCTION_SEED_FLAG = '--allow-production-seed';
export const PRODUCTION_SEED_ENV = 'ALLOW_PRODUCTION_SEED';

export function isProductionSeedEnv(env: SeedEnv): boolean {
  return env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
}

export function hasProductionSeedOverride(env: SeedEnv, argv: string[] = []): boolean {
  return env[PRODUCTION_SEED_ENV] === '1' || argv.includes(PRODUCTION_SEED_FLAG);
}

/**
 * The seed only creates/updates the platform super admin. It must never run
 * against production by accident (a stray seed run previously recreated the
 * deleted demo clinics). Production requires an explicit, deliberate flag.
 */
export function assertSeedAllowed(env: SeedEnv, argv: string[] = []): void {
  if (isProductionSeedEnv(env) && !hasProductionSeedOverride(env, argv)) {
    throw new Error(
      'Refusing to seed production. If this is deliberate, re-run with ' +
        `${PRODUCTION_SEED_FLAG} (or ${PRODUCTION_SEED_ENV}=1).`,
    );
  }
}
