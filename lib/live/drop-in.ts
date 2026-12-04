// A single live class ("drop-in"): one place in one scheduled online live class, paid once at booking.
// Pure rules only (no React, no database), so they can be unit-tested and used in the browser and on the server.
// The payment record is public.live_class_purchases; see supabase/migrations/20261204000200_single_live_class.sql.
import { gbp } from '../billing/offer-math';
import { tx } from '../i18n/translate';

/** What one class costs, in pence, and the currency. The server sets this; nothing from the browser is trusted. */
export const DROP_IN_PENCE = 999;
export const DROP_IN_CURRENCY = 'gbp';
/** How long an unpaid checkout stays open. Stripe's minimum is 30 minutes. */
export const DROP_IN_CHECKOUT_MINUTES = 30;

export const DROP_IN_LABEL = `Book this live class · ${gbp(DROP_IN_PENCE)}`;

export const bookPath = (session: string) => `/live/book/${session}`;
export const bookDonePath = (session: string) => `/live/book/${session}/done`;
/** The public link on the website timetable: remembers the class, then sends the visitor to sign in or sign up. */
export const publicBookPath = (session: string) => `/book/${session}`;

// The class a visitor chose on the website, kept while they sign in or create an account.
export const CLASS_COOKIE = 'bayse_class';
export const CLASS_COOKIE_MINUTES = 120;

export type PurchaseStatus = 'pending' | 'paid' | 'expired' | 'failed' | 'refund_due' | 'refunded';
export type Block = 'not_running' | 'too_far' | 'finished' | 'not_on_sale';

/** The feature flag that switches single-class sales on (Admin → Feature flags). Checked in the database. */
export const SINGLE_CLASS_FLAG = 'single_class_sales';

export const BLOCK_TEXT: Record<Block, { title: string; body: string }> = {
  not_running: { title: tx('This class is not running'), body: tx('It has been cancelled or is not on the timetable for that day. Nothing has been charged.') },
  too_far: { title: tx('This class is not open for booking'), body: tx('Classes can be booked up to two weeks ahead. Nothing has been charged.') },
  finished: { title: tx('This class has finished'), body: tx('Booking has closed for this class. Pick another class on the timetable.') },
  not_on_sale: { title: tx('Single classes are not on sale yet'), body: tx('Booking a class on its own opens soon. BAYSE Inner Circle includes unlimited live classes.') },
};

/** What a Stripe Checkout Session tells us about a single-class payment. */
export type CheckoutLike = {
  id: string;
  mode?: string | null;
  status?: string | null;
  payment_status?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string> | null;
  payment_intent?: string | { id: string } | null;
};

/**
 * What to do with a Checkout Session for a single class.
 * - fulfil: Stripe says the money has arrived (payment_status "paid"). Book the place.
 * - wait: checkout finished but the payment has not settled yet. Show "confirming payment"; Stripe sends
 *   checkout.session.async_payment_succeeded or …_failed later.
 * - close: checkout expired unpaid.
 * - ignore: still open, or not a single-class payment at all.
 * "no_payment_required" is never treated as paid: a single class always costs money.
 */
export function checkoutOutcome(s: CheckoutLike): 'fulfil' | 'wait' | 'close' | 'ignore' {
  if (s.mode !== 'payment' || !s.metadata?.live_class_purchase_id) return 'ignore';
  if (s.payment_status === 'paid') return 'fulfil';
  if (s.status === 'complete') return 'wait';
  if (s.status === 'expired') return 'close';
  return 'ignore';
}

export const paymentIntentId = (s: CheckoutLike) => (typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? null);

export type Upsell = { text: string; cta: string; href: string } | null;

/**
 * The Inner Circle offer shown in a finished single-class booking.
 * - Already a member (on trial or paying): nothing.
 * - Never had a membership: the free trial.
 * - Has used the trial: a plain invitation, no free-trial promise.
 * Both go straight into the Inner Circle payment step; the server decides the trial again there.
 */
export function innerCircleUpsell(o: { subscribed: boolean; hadMembership: boolean; hasLiveAccess: boolean }): Upsell {
  if (o.subscribed || o.hasLiveAccess) return null;
  const href = '/join?plan=club&billing=28_days';
  return o.hadMembership
    ? { text: tx('Enjoyed your class?'), cta: tx('Explore Inner Circle'), href }
    : { text: tx('Enjoyed your class?'), cta: tx('Try Inner Circle free for 7 days'), href };
}
