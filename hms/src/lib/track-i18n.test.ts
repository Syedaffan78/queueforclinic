import { describe, expect, it } from 'vitest';
import {
  TRACK_LANGS,
  TRACK_STRINGS,
  isTrackLang,
  trackActivityLabel,
  trackStateBanner,
} from './track-i18n';

describe('track i18n', () => {
  it('has exactly the 6 languages, Urdu RTL', () => {
    expect(TRACK_LANGS.map((l) => l.code)).toEqual(['en', 'hi', 'kn', 'ur', 'te', 'mr']);
    expect(TRACK_LANGS.find((l) => l.code === 'ur')?.rtl).toBe(true);
  });

  it('every language has every string non-empty', () => {
    for (const { code } of TRACK_LANGS) {
      const t = TRACK_STRINGS[code];
      for (const [k, v] of Object.entries(t)) {
        if (typeof v === 'string') expect(v.length, `${code}.${k}`).toBeGreaterThan(0);
        if (typeof v === 'function') expect(v('Dr X' as never).length, `${code}.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it('non-English differs from English for key patient text', () => {
    for (const code of ['hi', 'kn', 'ur', 'te', 'mr'] as const) {
      expect(TRACK_STRINGS[code].nowServing).not.toBe(TRACK_STRINGS.en.nowServing);
      expect(TRACK_STRINGS[code].notStarted).not.toBe(TRACK_STRINGS.en.notStarted);
      expect(TRACK_STRINGS[code].yourToken).not.toBe(TRACK_STRINGS.en.yourToken);
      expect(TRACK_STRINGS[code].confirm).not.toBe(TRACK_STRINGS.en.confirm);
    }
  });

  it('activity + break banner translate, doctor name kept', () => {
    expect(trackActivityLabel(TRACK_STRINGS.hi, 'break')).toBe(TRACK_STRINGS.hi.onBreak);
    expect(trackActivityLabel(TRACK_STRINGS.ur, 'in')).toBe(TRACK_STRINGS.ur.inOpd);
    expect(trackStateBanner(TRACK_STRINGS.kn, 'break', 'Dr Demo')).toContain('Dr Demo');
    expect(trackStateBanner(TRACK_STRINGS.en, 'in', 'Dr Demo')).toBeNull();
  });

  it('ahead count and lang guard', () => {
    expect(TRACK_STRINGS.en.ahead(99)).toBe('99 ahead');
    expect(TRACK_STRINGS.te.ahead(99)).toContain('99');
    expect(isTrackLang('ur')).toBe(true);
    expect(isTrackLang('fr')).toBe(false);
    expect(isTrackLang(null)).toBe(false);
  });
});
