import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRACK_STRINGS } from './track-i18n';

const page = readFileSync(new URL('../app/(shell)/track/[slug]/page.tsx', import.meta.url), 'utf8');

describe('completed patient screen', () => {
  it('terminal screen hides OPD hours, shift and live, call capsule only', () => {
    expect(page).toContain('{!terminal && <p');
    expect(page).toContain('{!terminal && (');
    expect(page).toContain('t.getWellSoon');
    expect(page).toContain('t.linkExpired');
    expect(page).toContain("mine.s === 'DONE'");
  });
  it('all languages split get-well and expired lines', () => {
    for (const s of Object.values(TRACK_STRINGS)) {
      expect(s.getWellSoon.length).toBeGreaterThan(3);
      expect(s.linkExpired.length).toBeGreaterThan(3);
    }
    expect(TRACK_STRINGS.en.getWellSoon).toBe('Get well soon.');
    expect(TRACK_STRINGS.en.linkExpired).toBe('This link has expired.');
  });
});
