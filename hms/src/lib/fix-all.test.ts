import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { reminderContextFor, reminderMessage, waActionForToken, welcomeMessage } from './whatsapp-messages';
import { normalizeBrowserToken } from './ultra-vote';

const base = { clinicName: 'Sharma Clinic', patientName: 'Aarav', tokenNumber: 10, trackLink: 'https://x.example/track/sharma?token=10' };

describe('patient-list WhatsApp action', () => {
  it('welcome recovery only when welcome not sent; reminder only after sent', () => {
    expect(waActionForToken('WAITING', false)).toBe('welcome');
    expect(waActionForToken('WAITING', true)).toBe('reminder');
    expect(waActionForToken('SKIPPED', false)).toBe('welcome');
    expect(waActionForToken('SKIPPED', true)).toBe('reminder');
  });
  it('no WhatsApp button for serving, done or cancelled', () => {
    for (const s of ['SERVING', 'DONE', 'CANCELLED'] as const) {
      expect(waActionForToken(s, false)).toBeNull();
      expect(waActionForToken(s, true)).toBeNull();
    }
  });
});

describe('truthful reminder wording', () => {
  it('calling-you-next only for first waiting, on-hold clause only when true', () => {
    expect(reminderContextFor('WAITING', true)).toBe('called-next');
    expect(reminderContextFor('WAITING', false)).toBe('waiting');
    expect(reminderContextFor('SKIPPED', false)).toBe('on-hold');
    const next = reminderMessage({ ...base, context: 'called-next', othersOnHold: true });
    expect(next).toContain('Reception is calling you next at Sharma Clinic. Other patients are on hold.');
    const nextNoHold = reminderMessage({ ...base, context: 'called-next', othersOnHold: false });
    expect(nextNoHold).toContain('calling you next');
    expect(nextNoHold).not.toContain('Other patients are on hold');
  });
  it('waiting and on-hold reminders never claim calling-next', () => {
    const waiting = reminderMessage({ ...base, context: 'waiting' });
    expect(waiting).toContain('your token is in the queue');
    expect(waiting).not.toContain('calling you next');
    const hold = reminderMessage({ ...base, context: 'on-hold' });
    expect(hold).toContain('Your token is on hold');
    expect(hold).not.toContain('Other patients are on hold');
    for (const m of [waiting, hold]) {
      expect(m).toContain('Name: Aarav');
      expect(m).toContain('Token: #010');
      expect(m).not.toContain('Thank you for booking');
    }
  });
  it('welcome is exactly the 4-line first message', () => {
    expect(welcomeMessage(base).split('\n')).toEqual([
      'Thank you for visiting Sharma Clinic',
      'Name: Aarav',
      'Token: #010',
      'Link: https://x.example/track/sharma?token=10',
    ]);
  });
});

describe('ultra vote browser token only (server)', () => {
  it('accepts browser tokens, rejects phone numbers and junk', () => {
    expect(normalizeBrowserToken('550e8400-e29b-41d4-a716-446655440000')).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(normalizeBrowserToken('a'.repeat(32))).toBe('a'.repeat(32));
    expect(normalizeBrowserToken('9642454545')).toBeNull();
    expect(normalizeBrowserToken('hello')).toBeNull();
    expect(normalizeBrowserToken('')).toBeNull();
    expect(normalizeBrowserToken(123)).toBeNull();
  });
});

describe('desk wiring guards', () => {
  const desk = fs.readFileSync('src/app/(shell)/app/desk/page.tsx', 'utf8');
  const phone = fs.readFileSync('src/components/ui/phone-input.tsx', 'utf8');
  it('per-job pending windows, no single-slot steal', () => {
    expect(desk).toContain('pendingWaRef.current.set(jobId, waWin)');
    expect(desk).toContain('pendingWaRef.current.get(job.id)');
    expect(desk).not.toContain('pendingWaRef.current?.win?.close()');
  });
  it('family pick forced before booking; phone change clears old details', () => {
    expect(desk).toContain('if (pickRequired)');
    expect(phone).toContain('needsPick: list.length > 1');
    expect(phone).toContain('{ cleared: true }');
    // Typed name wins: only a name that came from a pick is cleared.
    expect(desk).toContain("if (typedIsPick) setPatientName('')");
    expect(desk).not.toContain("if (meta?.cleared || (meta?.newPerson && !meta.keepName)) setPatientName('')");
  });
});
