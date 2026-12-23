import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { isTrackClosedView } from './domain';
import { TRACK_STRINGS } from './track-i18n';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const api = () => read('src/app/api/public/queue/route.ts');
const page = () => read('src/app/(shell)/track/[slug]/page.tsx');

describe('verdict fixes 2', () => {
  it('1 paused/expired/unknown patient wording is reason-specific, same terminal design', () => {
    // Public API names the reason; booleans kept for compatibility.
    expect(api()).toContain("unavailableReason: 'unknown'");
    expect(api()).toContain("expired: true, unavailableReason: 'expired'");
    expect(api()).toContain("clinicPaused: true, unavailableReason: 'paused'");

    // Page resolves the reason (API first, booleans/not-found as fallback)
    // and maps each reason to its own existing i18n wording.
    const p = page();
    expect(p).toContain("unavailableReason?: 'paused' | 'expired' | 'unknown'");
    expect(p).toContain("data.clinicPaused ? 'paused' : data.expired ? 'expired' : tokenView.state === 'not-found' ? 'unknown' : null");
    expect(p).toContain("unavailableReason === 'paused' ? t.queuePausedNow");
    expect(p).toContain("unavailableReason === 'expired' ? t.linkExpired");
    expect(p).toContain(': t.queueNotAvailable;');
    expect(p).toContain("unavailableReason === 'unknown' ? t.queueNotAvailableSub : t.callReceptionForHelp");
    // Terminal screen shows the reason wording, not one generic "paused".
    expect(p).toContain(": tokenView.state === 'cancelled' ? t.tokenCancelled : unavailableHeading}");
    expect(p).toContain("{tokenView.state === 'cancelled' ? t.tokenCancelledSub : unavailableSub}");
    expect(p).not.toContain(': t.queuePausedNow}');

    // The three headings are distinct in every language.
    for (const t of Object.values(TRACK_STRINGS)) {
      expect(new Set([t.queuePausedNow, t.linkExpired, t.queueNotAvailable]).size).toBe(3);
      expect(t.queueNotAvailableSub).not.toBe(t.callReceptionForHelp);
    }
    expect(TRACK_STRINGS.en.queuePausedNow).toBe('Queue is paused right now');
    expect(TRACK_STRINGS.en.linkExpired).toBe('This link has expired.');
    expect(TRACK_STRINGS.en.queueNotAvailable).toBe('Queue not available');
  });

  it('5 closed view only when serving, waiting AND on-hold are all zero', () => {
    const closed = { closed: true, nextOpening: { dayOffset: 0 as const, shift: 'Evening' as const, time: '5:30 PM' } };
    expect(isTrackClosedView(closed, null, 0, 0)).toBe(true);
    expect(isTrackClosedView(closed, null, 0, 1)).toBe(false); // on-hold wins over clock
    expect(isTrackClosedView(closed, null, 0, 3)).toBe(false);
    expect(isTrackClosedView(closed, 2, 0, 0)).toBe(false);
    expect(isTrackClosedView(closed, null, 2, 0)).toBe(false);
    expect(isTrackClosedView({ closed: false, nextOpening: null }, null, 0, 0)).toBe(false);
    expect(isTrackClosedView(undefined, null, 0, 0)).toBe(false);
    // Default keeps old 3-arg callers working (no hold info = zero).
    expect(isTrackClosedView(closed, null, 0)).toBe(true);

    // API counts on-hold (SKIPPED) and always sends holdCount.
    expect(api()).toContain("const holdCount = tokens.filter((t) => t.status === 'SKIPPED').length;");
    expect(api()).toContain('waitingCount,\n      holdCount,');
    expect(api().match(/holdCount: 0,/g)).toHaveLength(2); // expired + paused payloads

    // Page passes it through.
    expect(page()).toContain('holdCount?: number;');
    expect(page()).toContain('isTrackClosedView(data.opdState, data.servingToken, data.waitingCount, data.holdCount ?? 0)');
  });
});
