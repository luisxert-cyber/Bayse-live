'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getStripe } from '@/lib/billing/stripe';
import { isUuid } from '@/lib/billing/stripe-map';
import { trialDaysFor } from '@/lib/billing/trial-math';
import { hasAccount } from '@/lib/auth/account';
import { siteOrigin } from '@/lib/supabase/link';
import { checkoutRule, type Audience } from '@/lib/billing/studio-pricing';
import { createAdminClient } from '@/lib/supabase/admin';
import { claimReferral } from '@/lib/billing/referrals';
import { REF_COOKIE } from '@/lib/billing/referral-math';
import { isSellablePlan, stripePriceMismatch } from '@/lib/billing/offer-math';
import { ensureStripeCustomer } from '@/lib/billing/customer';
import { STRIPE_LOCALE } from '@/lib/i18n/config';
import { getLocale } from '@/lib/i18n/server';

export type CheckoutStart =
  | { clientSecret: string; error?: undefined }
  | { clientSecret?: undefined; error: 'signin' | 'price' | 'not_connected' | 'already' | 'failed' | 'included' | 'not_eligible' | 'use_studio_price' | 'retired' };

const LIVE = ['trialing', 'active', 'past_due'];

/**
 * Starts the in-app payment form (Stripe embedded Checkout: card, Apple Pay, Google Pay) for one price.
 * The browser only names a row in public.prices. Everything else is decided here on the server:
 * - The price must be active and belong to a plan that is on sale (Foundation or Inner Circle). BAYSE Black is
 *   no longer sold, so its prices are refused whatever the browser sends.
 * - The Stripe Price comes from that row (the approved online or studio mapping) and must charge the same
 *   amount, currency and interval the row says, so the price shown and the amount taken cannot differ.
 * - First membership: a 7-day free trial, once per account, whichever tier or billing interval. Card details are
 *   saved as the commitment, nothing is taken today, and the first payment is taken when the trial ends.
 * - Coming back after a previous membership: no second trial, the first payment is taken now.
 * - Studio-member prices: the database is asked whether this member has a verified, in-date £99 or £148 studio
 *   link. Without one the studio price is refused. An eligible member is never sold Foundation (it is included)
 *   and never charged the standard price, so the annual prices are not offered to them.
 * - One membership per account: someone with a running membership is refused, the account's existing Stripe
 *   Customer is reused, and a checkout already open for the same price is handed back instead of opening a
 *   second one (two tabs share one checkout; choosing a different price closes the old one).
 * The membership itself is only ever recorded from Stripe (webhook / verified session), never from the browser.
 */
export async function createMembershipCheckout(priceId: string): Promise<CheckoutStart> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !hasAccount(user)) return { error: 'signin' };
  if (!isUuid(priceId)) return { error: 'price' };

  const admin = createAdminClient();
  const [{ data: price }, { data: subs }] = await Promise.all([
    // Read with the server's key so a retired price is recognised and refused by name, not just "not found".
    admin.from('prices').select('id, stripe_price_id, trial_days, audience, active, amount_pence, currency, billing_interval, plans(key, sellable)').eq('id', priceId).maybeSingle(),
    supabase.from('subscriptions').select('status').eq('user_id', user.id),
  ]);
  if (!price) return { error: 'price' };
  const plan = price.plans as unknown as { key: string; sellable: boolean | null } | null;
  if (!isSellablePlan(plan?.key, plan?.sellable)) return { error: 'retired' };
  if (!price.active) return { error: 'price' };
  const audience = ((price as { audience?: string }).audience === 'studio' ? 'studio' : 'standard') as Audience;
  const planKey = plan?.key ?? '';
  const { data: eligibleRaw, error: eligibleError } = await supabase.rpc('studio_price_eligible');
  if (eligibleError) {
    console.error('[join] could not check studio eligibility:', eligibleError.message);
    return { error: 'failed' };
  }
  const rule = checkoutRule(planKey, audience, eligibleRaw === true);
  if (rule !== 'ok') return { error: rule };
  const studioPrice = audience === 'studio';
  if (!price.stripe_price_id) return { error: 'not_connected' };
  if ((subs ?? []).some((s) => LIVE.includes(s.status as string))) return { error: 'already' };

  // One free trial per account, across both tiers and both billing intervals (studio member prices too).
  const trialDays = trialDaysFor((subs ?? []).length > 0, price.trial_days as number);
  const onTrial = trialDays > 0;
  const email = user.email ?? user.new_email ?? undefined;

  // Refer a friend: if they arrived through a member's link, tie it to this account now. It only counts
  // for someone who has never had a membership, and the member's free week is only given once this
  // membership has actually started (Stripe tells us). Never blocks the payment step.
  if ((subs ?? []).length === 0) {
    try {
      const ref = (await cookies()).get(REF_COOKIE)?.value;
      if (ref) await claimReferral(admin, user.id, ref);
    } catch (e) {
      console.error('[join] could not read the referral link:', e instanceof Error ? e.message : e);
    }
  }

  let stripe: Awaited<ReturnType<typeof getStripe>>;
  try {
    stripe = await getStripe();
  } catch (e) {
    console.error('[join] payments not configured:', e instanceof Error ? e.message : e);
    return { error: 'not_connected' };
  }

  // The Stripe Price must charge what this row says. A key that cannot read prices skips the check.
  try {
    const live = await stripe.prices.retrieve(price.stripe_price_id as string);
    const mismatch = stripePriceMismatch({ amount_pence: price.amount_pence as number, currency: price.currency as string, billing_interval: price.billing_interval as string }, live);
    if (mismatch) {
      console.error(`[join] price ${price.id} does not match its Stripe price: ${mismatch}`);
      return { error: 'not_connected' };
    }
  } catch (e) {
    console.warn('[join] could not read the Stripe price to check it:', e instanceof Error ? e.message.slice(0, 120) : e);
  }

  try {
    const base = await siteOrigin();
    const customer = await ensureStripeCustomer(stripe, admin, user.id, email);
    const wanted = { bayse_kind: 'membership', bayse_price_id: price.id as string, bayse_trial_days: String(trialDays) };

    // A checkout already open for this member: the same one is handed back (a second tab, a refresh), and one
    // for a different price is closed so only the membership they mean to buy can be completed.
    try {
      const open = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 20 });
      for (const s of open.data) {
        if (s.mode !== 'subscription' || s.metadata?.bayse_kind !== 'membership') continue;
        const same = s.metadata?.bayse_price_id === wanted.bayse_price_id && s.metadata?.bayse_trial_days === wanted.bayse_trial_days;
        if (same && s.ui_mode === 'embedded' && s.client_secret) return { clientSecret: s.client_secret };
        await stripe.checkout.sessions.expire(s.id).catch(() => undefined);
      }
    } catch (e) {
      console.warn('[join] could not look for an open checkout:', e instanceof Error ? e.message.slice(0, 120) : e);
    }

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'embedded',
      mode: 'subscription',
      // Stripe's payment form in the member's language.
      locale: STRIPE_LOCALE[await getLocale()],
      // Card only, which includes Apple Pay and Google Pay. Pay-later and wallet apps are left out of memberships.
      payment_method_types: ['card'],
      line_items: [{ price: price.stripe_price_id as string, quantity: 1 }],
      client_reference_id: user.id,
      customer,
      subscription_data: { ...(onTrial ? { trial_period_days: trialDays } : {}), metadata: { bayse_user_id: user.id, bayse_audience: audience } },
      metadata: { bayse_user_id: user.id, bayse_audience: audience, ...wanted },
      // The studio-member price is already the discount: no codes stack on top of it.
      allow_promotion_codes: !studioPrice,
      // A trial always saves a payment method: that is the commitment, and it lets the membership
      // start when the trial ends. Without a trial, a 100%-off BAYSE code needs no card at all.
      payment_method_collection: onTrial ? 'always' : 'if_required',
      return_url: `${base}/join/done?session_id={CHECKOUT_SESSION_ID}`,
    });
    if (!session.client_secret) return { error: 'failed' };
    return { clientSecret: session.client_secret };
  } catch (e) {
    console.error('[join] could not start checkout:', e instanceof Error ? e.message : e);
    return { error: 'failed' };
  }
}

/**
 * TEMPORARY test-mode button on /join: skips payment and gives the signed-in account every
 * entitlement for 7 days, as a manual grant (the same kind BAYSE gives by hand). The database
 * function does the work and refuses unless the test_mode flag is on, so no service key is needed.
 * No Stripe customer, card or subscription is created.
 */
export async function enterTestMode(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !hasAccount(user)) redirect('/sign-in?next=/join');
  const { data, error } = await supabase.rpc('start_test_access');
  if (error) console.error('[join] test mode could not give access:', error.message);
  redirect(!error && data === true ? '/today' : '/join?test=failed');
}
