import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertSeedAllowed } from './seed-guard';

describe('seed production guard', () => {
  it('refuses NODE_ENV=production without explicit flag', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrow(/Refusing to seed production/);
  });

  it('refuses VERCEL_ENV=production without explicit flag', () => {
    expect(() => assertSeedAllowed({ VERCEL_ENV: 'production' })).toThrow(/Refusing to seed production/);
  });

  it('allows production only with explicit CLI flag', () => {
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production' }, ['--allow-production-seed']),
    ).not.toThrow();
  });

  it('allows production only with explicit env flag value 1', () => {
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: '1' }),
    ).not.toThrow();
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'true' }),
    ).toThrow(/Refusing to seed production/);
  });

  it('allows non-production seed', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertSeedAllowed({})).not.toThrow();
  });

  it('seed script contains no demo clinics', () => {
    const seed = readFileSync(path.join(process.cwd(), 'prisma/seed.ts'), 'utf8');
    expect(seed).not.toContain('Sharma Clinic');
    expect(seed).not.toContain('Sanjeevani Hospital');
    expect(seed).not.toContain('sharma-clinic');
    expect(seed).not.toContain('sanjeevani-hospital');
    expect(seed).toContain('assertSeedAllowed');
  });
});
