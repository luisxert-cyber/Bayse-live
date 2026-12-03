// Pure helpers for Refer a friend. No imports, so they can be unit-tested without a network.
// The reward: when a friend starts a membership through a member's link, the member's next payment
// is moved back 7 days. One free week per friend, no limit on friends.

const DAY_MS = 24 * 60 * 60 * 1000;

export const FREE_WEEK_DAYS = 7;
/** Remembers whose link a visitor arrived through, until they start a membership. */
export const REF_COOKIE = 'bayse_ref';
export const REF_COOKIE_DAYS = 30;
/** Set on the Stripe subscription of a paying member whose payment date has been moved back. */
export const FREE_WEEK_FLAG = 'bayse_free_week_member';

const CODE_RE = /^[A-Z0-9]{6,12}$/;

/** A referral code as typed or as it arrives in a link, tidied. null when it cannot be one. */
export function normaliseCode(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const code = v.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

export type RewardSub = {
  status: string;
  trial_end: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
};

/**
 * Why a free week cannot be added right now, or null when it can. A week that cannot be added is kept
 * and added later (when an overdue payment clears, for example), never lost.
 */
export function rewardBlocked(sub: RewardSub | null | undefined): null | 'no_membership' | 'cancelling' | 'payment_overdue' {
  if (!sub) return 'no_membership';
  if (sub.status === 'past_due') return 'payment_overdue';
  if (sub.status !== 'trialing' && sub.status !== 'active') return 'no_membership';
  if (sub.cancel_at_period_end || sub.cancel_at) return 'cancelling';
  return null;
}

/** When the next payment is due: the end of the free trial, or the end of the paid period. */
export function nextPaymentDate(sub: Pick<RewardSub, 'status' | 'trial_end' | 'current_period_end'>): string | null {
  return (sub.status === 'trialing' ? sub.trial_end : null) ?? sub.current_period_end ?? null;
}

/**
 * The date the next payment should move to for one free week.
 * `stored` is a date already worked out for this same free week on an earlier try. It is reused so
 * a retry can never add a second week:
 * - the payment is already on that date: nothing more to do;
 * - the payment is still before it: finish the move to that same date;
 * - the payment is now after it (time has moved on since the earlier try): work it out again.
 */
export function freeWeekTarget(currentNext: string, stored: string | null, now: number = Date.now()): { target: string; alreadyApplied: boolean } {
  const current = new Date(currentNext).getTime();
  if (stored) {
    const s = new Date(stored).getTime();
    if (Number.isFinite(s)) {
      if (Math.abs(s - current) < 60_000) return { target: stored, alreadyApplied: true };
      if (s > current && s > now) return { target: stored, alreadyApplied: false };
    }
  }
  const base = Number.isFinite(current) ? Math.max(current, now) : now;
  return { target: new Date(base + FREE_WEEK_DAYS * DAY_MS).toISOString(), alreadyApplied: false };
}

/** The share link for a code. */
export function referralLink(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/r/${code}`;
}
