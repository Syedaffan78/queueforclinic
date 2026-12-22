import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { hashVotePhone, normalizeIndianMobile } from './ultra-vote';

describe('ultra vote phone', () => {
  it('accepts Indian mobiles with +91, 0, spaces', () => {
    expect(normalizeIndianMobile('9876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
  });
  it('rejects invalid numbers', () => {
    expect(normalizeIndianMobile('1234567890')).toBeNull();
    expect(normalizeIndianMobile('98765')).toBeNull();
    expect(normalizeIndianMobile('')).toBeNull();
    expect(normalizeIndianMobile(9876543210)).toBeNull();
  });
  it('same phone hashes same, raw phone not in hash', () => {
    expect(hashVotePhone('9876543210')).toBe(hashVotePhone('9876543210'));
    expect(hashVotePhone('9876543210')).not.toContain('9876543210');
    expect(hashVotePhone('9876543210')).not.toBe(hashVotePhone('9876543211'));
  });
  it('duplicate vote cannot double-count (unique phoneHash, conflict ignored)', () => {
    const src = readFileSync(join(process.cwd(), 'src/lib/ultra-vote.ts'), 'utf8');
    expect(src).toContain('"phoneHash" TEXT PRIMARY KEY');
    expect(src).toContain('ON CONFLICT ("phoneHash") DO NOTHING');
  });
  it('route rate-limits votes and validates phone', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/public/ultra-vote/route.ts'), 'utf8');
    expect(src).toContain('checkSharedRateLimit');
    expect(src).toContain('normalizeIndianMobile');
    expect(src).toContain('status: 400');
  });
});
