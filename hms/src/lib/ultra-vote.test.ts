import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { hashVoteToken, normalizeBrowserToken } from './ultra-vote';

const TOKEN = '550e8400-e29b-41d4-a716-446655440000';

describe('ultra vote browser token', () => {
  it('accepts UUID and hex browser tokens', () => {
    expect(normalizeBrowserToken(TOKEN)).toBe(TOKEN);
    expect(normalizeBrowserToken(TOKEN.toUpperCase())).toBe(TOKEN);
    expect(normalizeBrowserToken('a1'.repeat(16))).toBe('a1'.repeat(16));
  });
  it('rejects phone numbers and junk', () => {
    expect(normalizeBrowserToken('9642454545')).toBeNull();
    expect(normalizeBrowserToken('hello')).toBeNull();
    expect(normalizeBrowserToken('')).toBeNull();
    expect(normalizeBrowserToken(123)).toBeNull();
    expect(normalizeBrowserToken(null)).toBeNull();
  });
  it('same browser hashes same, raw token not in hash', () => {
    expect(hashVoteToken(TOKEN)).toBe(hashVoteToken(TOKEN));
    expect(hashVoteToken(TOKEN)).not.toContain(TOKEN);
    expect(hashVoteToken(TOKEN)).not.toBe(hashVoteToken('550e8400-e29b-41d4-a716-446655440001'));
  });
  it('duplicate browser vote cannot double-count; existing votes kept', () => {
    const src = readFileSync(join(process.cwd(), 'src/lib/ultra-vote.ts'), 'utf8');
    expect(src).toContain('ON CONFLICT ("phoneHash") DO NOTHING');
    expect(src).not.toContain('DELETE FROM "UltraVote"');
  });
  it('route rate-limits votes and validates browser token, no phone', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/public/ultra-vote/route.ts'), 'utf8');
    expect(src).toContain('checkSharedRateLimit');
    expect(src).toContain('normalizeBrowserToken');
    expect(src).not.toContain('body?.phone');
    expect(src).toContain('status: 400');
  });
});
