import { describe, expect, it, vi } from 'vitest';
import {
  clinicsNeedingRenewalAttention,
  getRenewalInfo,
  renewalNotice,
} from './renewal';
import {
  buildRenewalReminderEmail,
  isRenewalReminderEmailEnabled,
  sendRenewalReminderEmail,
} from './renewal-email';

const DAY = 86_400_000;
const NOW = new Date('2026-12-20T10:00:00.000Z').getTime();
const at = (daysFromNow: number) => new Date(NOW + daysFromNow * DAY);
const clinic = (daysFromNow: number, extra: object = {}) => ({
  status: 'ACTIVE',
  renewsAt: at(daysFromNow),
  graceDays: 3,
  ...extra,
});

describe('getRenewalInfo', () => {
  it('is ok when expiry is more than 7 days away', () => {
    const info = getRenewalInfo(clinic(8), NOW);
    expect(info.state).toBe('ok');
    expect(info.daysToExpiry).toBe(8);
    expect(renewalNotice(clinic(8), NOW)).toBeNull();
  });

  it('is due-soon at exactly 7 days and at 1 day', () => {
    expect(getRenewalInfo(clinic(7), NOW)).toMatchObject({ state: 'due-soon', daysToExpiry: 7 });
    expect(getRenewalInfo(clinic(1), NOW)).toMatchObject({ state: 'due-soon', daysToExpiry: 1 });
    expect(renewalNotice(clinic(7), NOW)?.badgeLabel).toBe('Renews in 7 days');
    expect(renewalNotice(clinic(1), NOW)?.badgeLabel).toBe('Renews in 1 day');
  });

  it('rounds partial days away from zero', () => {
    // Ends in 6 days 23 hours -> reads as 7 days, still due-soon.
    const soon = { status: 'ACTIVE', renewsAt: new Date(NOW + 7 * DAY - 3_600_000), graceDays: 3 };
    expect(getRenewalInfo(soon, NOW)).toMatchObject({ state: 'due-soon', daysToExpiry: 7 });
    // Ended 1 hour ago -> -1, in grace.
    const justEnded = { status: 'ACTIVE', renewsAt: new Date(NOW - 3_600_000), graceDays: 3 };
    expect(getRenewalInfo(justEnded, NOW)).toMatchObject({ state: 'grace', daysToExpiry: -1 });
  });

  it('is due-soon on the renewal day itself', () => {
    const info = getRenewalInfo(clinic(0), NOW);
    expect(info.state).toBe('due-soon');
    expect(renewalNotice(clinic(0), NOW)?.message).toContain('ends today');
  });

  it('is grace after renewsAt until graceDays run out, then expired', () => {
    expect(getRenewalInfo(clinic(-1), NOW)).toMatchObject({ state: 'grace', graceDaysLeft: 2 });
    expect(getRenewalInfo(clinic(-3), NOW).state).toBe('grace'); // grace end == now, queue still on
    expect(getRenewalInfo(clinic(-4), NOW).state).toBe('expired');
    expect(renewalNotice(clinic(-4), NOW)?.badgeLabel).toBe('Plan expired');
    expect(renewalNotice(clinic(-4), NOW)?.message).toContain('queue is paused');
  });

  it('with zero grace days, expiry is immediate', () => {
    expect(getRenewalInfo(clinic(-1, { graceDays: 0 }), NOW).state).toBe('expired');
  });

  it('handles string dates (API JSON) and invalid/missing dates', () => {
    expect(getRenewalInfo({ status: 'ACTIVE', renewsAt: at(3).toISOString(), graceDays: 3 }, NOW).state).toBe('due-soon');
    expect(getRenewalInfo({ status: 'ACTIVE', renewsAt: 'not-a-date', graceDays: 3 }, NOW)).toMatchObject({
      state: 'unknown',
      daysToExpiry: null,
    });
    expect(renewalNotice({ status: 'ACTIVE', renewsAt: null, graceDays: 3 }, NOW)).toBeNull();
    expect(renewalNotice({ status: 'ACTIVE', renewsAt: undefined, graceDays: 3 }, NOW)).toBeNull();
  });

  it('shows no renewal notice for suspended clinics', () => {
    expect(renewalNotice(clinic(-10, { status: 'SUSPENDED' }), NOW)).toBeNull();
    expect(renewalNotice(clinic(2, { status: 'SUSPENDED' }), NOW)).toBeNull();
  });
});

describe('clinicsNeedingRenewalAttention', () => {
  it('keeps only due/grace/expired, soonest first, suspended excluded', () => {
    const rows = [
      { name: 'Fine', ...clinic(30) },
      { name: 'DueSoon', ...clinic(5) },
      { name: 'Expired', ...clinic(-10) },
      { name: 'Grace', ...clinic(-1) },
      { name: 'SuspendedExpired', ...clinic(-20, { status: 'SUSPENDED' }) },
    ];
    const out = clinicsNeedingRenewalAttention(rows, NOW);
    expect(out.map((x) => x.clinic.name)).toEqual(['Expired', 'Grace', 'DueSoon']);
    expect(out.map((x) => x.notice.state)).toEqual(['expired', 'grace', 'due-soon']);
  });

  it('returns empty when every clinic is fine', () => {
    expect(clinicsNeedingRenewalAttention([clinic(30), clinic(90)], NOW)).toEqual([]);
  });
});

describe('renewal reminder email (mock sender, never real)', () => {
  const params = {
    to: 'clinic@example.com',
    recipientName: 'Dr Test',
    clinicName: 'Test <Clinic> & Co',
    plan: 'BASIC',
    clinic: clinic(3),
  };

  it('flag is off by default and only exact "true" enables it', () => {
    expect(isRenewalReminderEmailEnabled({})).toBe(false);
    expect(isRenewalReminderEmailEnabled({ RENEWAL_REMINDER_EMAIL_ENABLED: 'false' })).toBe(false);
    expect(isRenewalReminderEmailEnabled({ RENEWAL_REMINDER_EMAIL_ENABLED: '1' })).toBe(false);
    expect(isRenewalReminderEmailEnabled({ RENEWAL_REMINDER_EMAIL_ENABLED: 'true' })).toBe(true);
  });

  it('does not call the sender while disabled, even when due', async () => {
    const send = vi.fn(async () => ({ id: 'mock-id' }));
    const res = await sendRenewalReminderEmail(params, { env: {}, nowMs: NOW, send });
    expect(res).toEqual({ sent: false, reason: 'disabled' });
    expect(send).not.toHaveBeenCalled();
  });

  it('does not send when enabled but the plan is not due', async () => {
    const send = vi.fn(async () => ({ id: 'mock-id' }));
    const res = await sendRenewalReminderEmail(
      { ...params, clinic: clinic(30) },
      { env: { RENEWAL_REMINDER_EMAIL_ENABLED: 'true' }, nowMs: NOW, send }
    );
    expect(res).toEqual({ sent: false, reason: 'not-due' });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends once via the mock when enabled and due, with escaped HTML', async () => {
    const send = vi.fn(async (_msg: { from: string; to: string; subject: string; html: string }) => ({ id: 'mock-id' }));
    const res = await sendRenewalReminderEmail(params, {
      env: { RENEWAL_REMINDER_EMAIL_ENABLED: 'true' },
      nowMs: NOW,
      send,
    });
    expect(res).toEqual({ sent: true, id: 'mock-id' });
    expect(send).toHaveBeenCalledTimes(1);
    const msg = send.mock.calls[0][0];
    expect(msg.to).toBe('clinic@example.com');
    expect(msg.subject).toContain('plan ends on');
    expect(msg.html).toContain('Test &lt;Clinic&gt; &amp; Co');
    expect(msg.html).not.toContain('<Clinic>');
    expect(msg.html).toContain('ends in 3 days');
  });

  it('reports not-configured when enabled, due, but no Resend key and no mock', async () => {
    const res = await sendRenewalReminderEmail(params, {
      env: { RENEWAL_REMINDER_EMAIL_ENABLED: 'true' },
      nowMs: NOW,
    });
    expect(res).toEqual({ sent: false, reason: 'not-configured' });
  });

  it('builds an expired-plan subject', () => {
    const notice = renewalNotice(clinic(-10), NOW);
    expect(notice).not.toBeNull();
    const { subject } = buildRenewalReminderEmail({ ...params, clinic: clinic(-10) }, notice!);
    expect(subject).toContain('plan has ended');
  });
});
