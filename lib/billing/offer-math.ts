import { tx } from '../i18n/translate';
// Pure rules for the online membership offer. No imports, so they can be unit-tested without a network.
//
// Two memberships are sold: BAYSE Foundation and BAYSE Inner Circle. Each can be paid every 28 days or once a
// year. BAYSE Black is no longer sold; members already on it keep it (see RETIRED_PLAN_KEYS).
// What is actually charged is the Stripe Price mapped to a row in public.prices. The amounts here are the public
// online prices the website shows; tests/unit/offer.test.ts checks they match the database migration.

export type BillingInterval = '28_days' | 'year';

/** Internal plan keys (unchanged since launch): essential = Foundation, club = Inner Circle, coaching = Black. */
export const SELLABLE_PLAN_KEYS = ['essential', 'club'] as const;
export const RETIRED_PLAN_KEYS = ['coaching'] as const;
export type SellablePlanKey = (typeof SELLABLE_PLAN_KEYS)[number];

/** May this plan be sold or upgraded to? The database flag (plans.sellable) and this list must both agree. */
export function isSellablePlan(key: string | null | undefined, sellableFlag: boolean | null | undefined = true): boolean {
  return sellableFlag !== false && (SELLABLE_PLAN_KEYS as readonly string[]).includes(key ?? '');
}

/** Public online prices, in pence. */
export const STANDARD_PENCE: Record<SellablePlanKey, Record<BillingInterval, number>> = {
  essential: { '28_days': 1999, year: 16900 },
  club: { '28_days': 3999, year: 33900 },
};

/** Every 28 days means 13 payments in 52 weeks. */
export const PAYMENTS_PER_YEAR = 13;

/** "£339" for whole pounds, "£39.99" otherwise. */
export function gbp(pence: number): string {
  const pounds = pence / 100;
  return `£${Number.isInteger(pounds) ? pounds.toLocaleString('en-GB') : pounds.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** What 13 payments at the every-28-days rate come to over 52 weeks. */
export const yearAt28DayRate = (every28Pence: number) => every28Pence * PAYMENTS_PER_YEAR;

/** What paying annually saves against 13 payments at the every-28-days rate. Never negative. */
export const annualSaving = (every28Pence: number, annualPence: number) => Math.max(0, yearAt28DayRate(every28Pence) - annualPence);

/** The annual price spread over 12 calendar months, to the nearest penny. For comparison only: it is billed yearly. */
export const monthlyEquivalent = (annualPence: number) => Math.round(annualPence / 12);

/**
 * The saving as months of membership at the every-28-days rate, to one decimal place ("about 4.2 months").
 * A month at that rate is a twelfth of the 13 payments.
 */
export const savingInMonths = (every28Pence: number, annualPence: number) =>
  every28Pence > 0 ? Math.round((annualSaving(every28Pence, annualPence) / (yearAt28DayRate(every28Pence) / 12)) * 10) / 10 : 0;

export const INTERVAL_LABEL: Record<BillingInterval, string> = { '28_days': 'Every 28 days', year: 'Annual' };
export const ANNUAL_OFFER = 'Pay annually and get 4 months on us';
export const ANNUAL_SAVING_NOTE = 'Saving compared with 13 payments at the every-28-days rate over 52 weeks.';

/** "billed yearly", "billed every 28 days". Any other interval (old monthly test rows) reads as monthly. */
export function billedText(interval: string): string {
  return interval === 'year' ? tx('billed yearly') : interval === '28_days' ? tx('billed every 28 days') : tx('billed monthly');
}
/** "a year", "every 28 days". */
export function perText(interval: string): string {
  return interval === 'year' ? tx('a year') : interval === '28_days' ? tx('every 28 days') : tx('a month');
}

/** A billing interval from a link or cookie. null when it is not one. */
export function parseInterval(v: unknown): BillingInterval | null {
  if (v === 'year' || v === 'annual' || v === 'yearly') return 'year';
  if (v === '28_days' || v === '28' || v === '28-days') return '28_days';
  return null;
}

/**
 * The button and the line beside it on a plan card.
 * - Eligible for the free trial: "Start 7 days free" · "7 days free, then £339 billed yearly".
 * - Not eligible (has had a membership before): "Join Inner Circle" · "£339 due today, then billed yearly".
 * `format` writes the amount; it is pounds unless the member pays in euros (lib/billing/currency.ts).
 */
export function planCta(planName: string, amountPence: number, interval: string, trialDays: number, format: (minor: number) => string = gbp): { button: string; line: string } {
  const short = planName.replace(/^BAYSE /, '');
  if (trialDays > 0) return { button: `Start ${trialDays} days free`, line: `${trialDays} days free, then ${format(amountPence)} ${billedText(interval)}` };
  return { button: `Join ${short}`, line: `${format(amountPence)} due today, then ${billedText(interval)}` };
}

// The plan a visitor picked on the pricing page, carried through sign-up in a cookie until the payment step.
// It is only a preference: the server looks the price up again from its own approved list before any payment.
export const PLAN_COOKIE = 'bayse_plan';
export const PLAN_COOKIE_MINUTES = 120;
export type PlanChoice = { plan: SellablePlanKey; interval: BillingInterval };

export const planChoiceValue = (c: PlanChoice) => `${c.plan}.${c.interval}`;

/** Reads "club.year". Anything that is not a plan on sale and a real interval is ignored. */
export function parsePlanChoice(plan: unknown, interval?: unknown): PlanChoice | null {
  let p = plan, i = interval;
  if (typeof plan === 'string' && interval === undefined && plan.includes('.')) [p, i] = plan.split('.', 2);
  const iv = parseInterval(i);
  if (typeof p !== 'string' || !iv || !(SELLABLE_PLAN_KEYS as readonly string[]).includes(p)) return null;
  return { plan: p as SellablePlanKey, interval: iv };
}

export type OfferPrice = { id: string; plan_id: string; billing_interval: string; audience?: string | null };

/** The price for a plan and interval from the prices this member may be shown. */
export function pickPrice<T extends OfferPrice>(prices: T[], planId: string, interval: BillingInterval): T | null {
  return prices.find((p) => p.plan_id === planId && p.billing_interval === interval) ?? null;
}

/** The intervals on offer in a list of prices: every 28 days first (it is the default), then annual. */
export function intervalsOffered(prices: OfferPrice[]): BillingInterval[] {
  const has = (i: BillingInterval) => prices.some((p) => p.billing_interval === i);
  return (['28_days', 'year'] as const).filter(has);
}

export type StripePriceLike = { unit_amount?: number | null; currency?: string | null; active?: boolean | null; recurring?: { interval?: string | null; interval_count?: number | null } | null };

/**
 * Does a Stripe Price charge what our price row says? Checked when a price id is mapped and again before
 * checkout, so the price shown, the amount due, the renewal cadence and the amount Stripe takes cannot drift.
 * Returns null when they match, or a short reason.
 */
export function stripePriceMismatch(row: { amount_pence: number; currency: string; billing_interval: string }, price: StripePriceLike): string | null {
  if (price.active === false) return 'The Stripe price is archived';
  if (price.unit_amount !== row.amount_pence) return `Stripe charges ${price.unit_amount ?? 'nothing'} but this price is ${row.amount_pence}`;
  if ((price.currency ?? '').toLowerCase() !== row.currency.toLowerCase()) return `Stripe currency is ${price.currency}`;
  const r = price.recurring, n = r?.interval_count ?? 1;
  if (!r?.interval) return 'The Stripe price is not recurring';
  const ok = row.billing_interval === 'year' ? r.interval === 'year' && n === 1
    : row.billing_interval === '28_days' ? (r.interval === 'week' && n === 4) || (r.interval === 'day' && n === 28)
    : r.interval === 'month' && n === 1;
  return ok ? null : `Stripe bills every ${n} ${r.interval}(s), not ${perText(row.billing_interval)}`;
}
