// What a member will be charged next and when. Pure, so it can be unit-tested.
// The account billing screen asks Stripe first (its preview of the next invoice is the truth, including codes,
// credits and a Refer a friend free week). This is the fallback from BAYSE's own record of the membership.
import { nextPaymentDate } from './referral-math';

export type NextPayment = { amountPence: number | null; currency: string; at: string | null; source: 'stripe' | 'record' };

type SubLike = { status: string; trial_end: string | null; current_period_end: string | null; cancel_at_period_end: boolean; cancel_at: string | null };
type PriceLike = { amount_pence: number; currency: string } | null;

export function nextPaymentFromRecord(sub: SubLike, price: PriceLike): NextPayment | null {
  if (!['trialing', 'active', 'past_due'].includes(sub.status)) return null;
  // Cancelled to end with the current period (or trial): nothing more is taken.
  if (sub.cancel_at_period_end) return null;
  const at = nextPaymentDate(sub);
  // Cancelled with a set end date: a payment is only still due if it falls before that date
  // (the one final 28-day payment inside the notice period).
  if (sub.cancel_at && at && new Date(sub.cancel_at).getTime() <= new Date(at).getTime() + 60_000) return null;
  return { amountPence: price?.amount_pence ?? null, currency: price?.currency ?? 'gbp', at, source: 'record' };
}

/** From Stripe's preview of the next invoice. null when Stripe says there is none. */
export function nextPaymentFromPreview(inv: { amount_due?: number | null; currency?: string | null; next_payment_attempt?: number | null; period_end?: number | null } | null | undefined): NextPayment | null {
  if (!inv || typeof inv.amount_due !== 'number') return null;
  const when = inv.next_payment_attempt ?? inv.period_end ?? null;
  return { amountPence: inv.amount_due, currency: (inv.currency ?? 'gbp').toLowerCase(), at: typeof when === 'number' ? new Date(when * 1000).toISOString() : null, source: 'stripe' };
}
