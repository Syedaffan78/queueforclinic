// Renewal reminder logic. Pure functions, no I/O, safe to import on client or server.
//
// Source of truth is Clinic.renewsAt (plan end / renewal date) plus Clinic.graceDays,
// matching isClinicPaused() in domain.ts: the queue keeps running until
// renewsAt + graceDays, then it pauses. No schema change was needed for reminders.

export const RENEWAL_REMINDER_WINDOW_DAYS = 7;

const DAY_MS = 86_400_000;

export type RenewalState = 'ok' | 'due-soon' | 'grace' | 'expired' | 'unknown';

export interface RenewalClinicLike {
  status?: string | null;
  renewsAt?: Date | string | null;
  graceDays?: number | null;
}

export interface RenewalInfo {
  state: RenewalState;
  /** Whole days until renewsAt. Negative once renewsAt has passed. Null if date is invalid/missing. */
  daysToExpiry: number | null;
  /** Whole grace days left after renewsAt. Only set in the grace state. */
  graceDaysLeft: number | null;
  renewsAt: Date | null;
}

export interface RenewalNotice extends RenewalInfo {
  state: 'due-soon' | 'grace' | 'expired';
  /** Short label for badges, e.g. "Renews in 3 days" / "Expired". */
  badgeLabel: string;
  /** Plain-words banner text for the clinic. */
  message: string;
}

function parseDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

export function formatRenewalDate(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getRenewalInfo(clinic: RenewalClinicLike, nowMs: number = Date.now()): RenewalInfo {
  const renewsAt = parseDate(clinic.renewsAt);
  if (!renewsAt) return { state: 'unknown', daysToExpiry: null, graceDaysLeft: null, renewsAt: null };

  const diffMs = renewsAt.getTime() - nowMs;
  // Round away from zero so "ends in 6 days 23 hours" reads as 7 days,
  // and "ended 1 hour ago" reads as -1, never a misleading 0.
  const daysToExpiry = diffMs >= 0 ? Math.ceil(diffMs / DAY_MS) : Math.floor(diffMs / DAY_MS);
  const graceDays = Math.max(0, Math.floor(clinic.graceDays ?? 0));
  const graceEndMs = renewsAt.getTime() + graceDays * DAY_MS;

  if (diffMs > RENEWAL_REMINDER_WINDOW_DAYS * DAY_MS) {
    return { state: 'ok', daysToExpiry, graceDaysLeft: null, renewsAt };
  }
  if (diffMs >= 0) {
    return { state: 'due-soon', daysToExpiry, graceDaysLeft: null, renewsAt };
  }
  if (nowMs <= graceEndMs) {
    return {
      state: 'grace',
      daysToExpiry,
      graceDaysLeft: Math.max(0, Math.ceil((graceEndMs - nowMs) / DAY_MS)),
      renewsAt,
    };
  }
  return { state: 'expired', daysToExpiry, graceDaysLeft: null, renewsAt };
}

/**
 * Banner/badge notice for a clinic, or null when no reminder should show
 * (plan fine, date unknown, or clinic suspended for another reason).
 */
export function renewalNotice(clinic: RenewalClinicLike, nowMs: number = Date.now()): RenewalNotice | null {
  if (clinic.status === 'SUSPENDED') return null;
  const info = getRenewalInfo(clinic, nowMs);
  if (info.state === 'ok' || info.state === 'unknown' || !info.renewsAt) return null;

  const date = formatRenewalDate(info.renewsAt);
  if (info.state === 'due-soon') {
    const days = info.daysToExpiry ?? 0;
    return {
      ...info,
      state: 'due-soon',
      badgeLabel: days <= 0 ? 'Renews today' : `Renews in ${days} day${days === 1 ? '' : 's'}`,
      message:
        days <= 0
          ? `Your plan ends today (${date}). Please renew now so your queue keeps running.`
          : `Your plan ends in ${days} day${days === 1 ? '' : 's'} (${date}). Please renew soon so your queue keeps running.`,
    };
  }
  if (info.state === 'grace') {
    const left = info.graceDaysLeft ?? 0;
    return {
      ...info,
      state: 'grace',
      badgeLabel: 'Plan ended — grace period',
      message: `Your plan ended on ${date}. You have ${left} grace day${left === 1 ? '' : 's'} left — please renew now, after that your queue will pause.`,
    };
  }
  return {
    ...info,
    state: 'expired',
    badgeLabel: 'Plan expired',
    message: `Your plan ended on ${date} and the grace period is over, so your queue is paused. Please contact us to renew.`,
  };
}

/**
 * Clinics the superadmin should chase: expiring within the reminder window,
 * in grace, or expired. Suspended clinics are excluded (already actioned).
 * Sorted by soonest renewsAt first.
 */
export function clinicsNeedingRenewalAttention<T extends RenewalClinicLike>(
  clinics: readonly T[],
  nowMs: number = Date.now()
): Array<{ clinic: T; notice: RenewalNotice }> {
  return clinics
    .map((clinic) => ({ clinic, notice: renewalNotice(clinic, nowMs) }))
    .filter((x): x is { clinic: T; notice: RenewalNotice } => x.notice !== null)
    .sort((a, b) => (a.notice.renewsAt?.getTime() ?? 0) - (b.notice.renewsAt?.getTime() ?? 0));
}
