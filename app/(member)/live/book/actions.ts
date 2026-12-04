'use server';

import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/billing/stripe';
import { ensureStripeCustomer } from '@/lib/billing/customer';
import { hasAccount } from '@/lib/auth/account';
import { siteOrigin } from '@/lib/supabase/link';
import { parseSessionId, sessionId } from '@/lib/live/session';
import { CLASS_COOKIE, DROP_IN_CHECKOUT_MINUTES, bookDonePath } from '@/lib/live/drop-in';
import { DROP_IN_MINOR, currencyForLocale, isCurrency } from '@/lib/billing/currency';
import { getLocale } from '@/lib/i18n/server';
import { STRIPE_LOCALE } from '@/lib/i18n/config';

export type ClassCheckoutStart =
  | { clientSecret: string; error?: undefined }
  | { clientSecret?: undefined; error: 'signin' | 'price' | 'not_connected' | 'failed' | 'closed' | 'booked' | 'class_included' };

/**
 * Starts the in-app payment form for ONE place in ONE live class: a one-time £9.99 payment.
 * Everything that matters is decided here on the server:
 * - who is paying (the signed-in account) and for which class and date (checked against the timetable with the
 *   same booking rules members' bookings use: running that day, inside the booking window, not finished);
 * - the amount and currency (never taken from the browser);
 * - one purchase per person per class: someone who has already paid is told so, and a checkout that is still
 *   open is handed back rather than opening a second one (a refresh or a second tab carries on with the same
 *   payment).
 * Members whose plan includes live classes are sent to their included booking instead of being charged.
 * The booking itself is only ever made from Stripe's confirmation (signed webhook / verified session).
 */
export async function createClassCheckout(session: string): Promise<ClassCheckoutStart> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !hasAccount(user)) return { error: 'signin' };
  const parsed = parseSessionId(session);
  if (!parsed) return { error: 'price' };

  // They are back at their class: the reminder that carried it through sign-in is no longer needed.
  try {
    const jar = await cookies();
    jar.delete(CLASS_COOKIE);
    // On the live site the cookie is shared between thebayseclub.com and www, so it is cleared there too.
    if ((await siteOrigin()).replace(/^https?:\/\/(www\.)?/, '').split(':')[0] === 'thebayseclub.com') jar.set(CLASS_COOKIE, '', { path: '/', domain: 'thebayseclub.com', maxAge: 0 });
  } catch { /* nothing to clear */ }

  // Included with their plan: nothing to pay.
  const { data: entitled } = await supabase.rpc('has_entitlement', { k: 'live_classes' });
  if (entitled === true) return { error: 'class_included' };

  const admin = createAdminClient();
  // £9.99, or €11.99 for someone using the Club in a euro language. Pounds start a purchase exactly the way
  // they always have. Euros start it through a second database function that also records the currency.
  const wanted = currencyForLocale(await getLocale());
  const startArgs = { p_user: user.id, p_class: parsed.classId, p_date: parsed.date, p_amount: DROP_IN_MINOR[wanted] };
  const { data: started, error: startError } = wanted === 'gbp'
    ? await admin.rpc('live_class_purchase_start', startArgs)
    : await admin.rpc('live_class_purchase_start_in', { ...startArgs, p_currency: wanted });
  const purchase = (Array.isArray(started) ? started[0] : started) as { id: string | null; status: string | null; stripe_checkout_id: string | null; block: string | null } | null;
  if (startError || !purchase) {
    console.error('[class] could not start a purchase:', startError?.message ?? 'no row');
    return { error: 'failed' };
  }
  if (purchase.block || !purchase.id) return { error: 'closed' };
  if (purchase.status === 'paid') return { error: 'booked' };

  let stripe: Awaited<ReturnType<typeof getStripe>>;
  try {
    stripe = await getStripe();
  } catch (e) {
    console.error('[class] payments not configured:', e instanceof Error ? e.message : e);
    return { error: 'not_connected' };
  }

  try {
    // Carry on with the checkout that is already open for this purchase, if there is one.
    if (purchase.stripe_checkout_id) {
      const existing = await stripe.checkout.sessions.retrieve(purchase.stripe_checkout_id);
      if (existing.status === 'open' && existing.client_secret) return { clientSecret: existing.client_secret };
      if (existing.status === 'complete') return { error: 'booked' }; // paid or settling: the page shows which
    }

    // Stripe is asked for exactly what the purchase recorded. If this purchase was started earlier in the other
    // currency (the buyer changed language part-way), the recorded amount and currency are the ones charged, so
    // the payment always matches the record and is never set aside for a refund by mistake.
    const { data: recorded } = await admin.from('live_class_purchases').select('amount_pence, currency').eq('id', purchase.id).maybeSingle();
    const charge = recorded && isCurrency(recorded.currency) && Number.isInteger(recorded.amount_pence) && (recorded.amount_pence as number) > 0
      ? { currency: recorded.currency, amount: recorded.amount_pence as number }
      : { currency: wanted, amount: DROP_IN_MINOR[wanted] };

    const { data: cls } = await admin.from('live_classes').select('name, starts_at, minutes').eq('id', parsed.classId).maybeSingle();
    const when = cls ? new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${parsed.date}T12:00:00Z`)) + ` · ${String(cls.starts_at).slice(0, 5)} UK time` : parsed.date;
    const base = await siteOrigin();
    const sid = sessionId(parsed.classId, parsed.date);
    const customer = await ensureStripeCustomer(stripe, admin, user.id, user.email ?? user.new_email ?? undefined);
    const meta = { bayse_user_id: user.id, bayse_kind: 'live_class', live_class_purchase_id: purchase.id, live_class_id: parsed.classId, live_class_date: parsed.date };
    // Rounded up to the next five minutes, so two requests sent together ask Stripe for exactly the same checkout
    // and (with the idempotency key below) get the same one back.
    const expires = Math.ceil(Date.now() / 300_000) * 300 + DROP_IN_CHECKOUT_MINUTES * 60;
    const checkout = await stripe.checkout.sessions.create({
      ui_mode: 'embedded',
      mode: 'payment',
      // Stripe's payment form in the member's language.
      locale: STRIPE_LOCALE[await getLocale()],
      // Card only, which includes Apple Pay and Google Pay: the payment is confirmed at once.
      payment_method_types: ['card'],
      line_items: [{ quantity: 1, price_data: { currency: charge.currency, unit_amount: charge.amount, product_data: { name: `Live class · ${cls?.name ?? 'BAYSE live class'}`, description: `${when} · ${cls?.minutes ?? 40} minutes · one place` } } }],
      client_reference_id: user.id,
      customer,
      metadata: meta,
      payment_intent_data: { metadata: meta, description: `The BAYSE Club live class · ${cls?.name ?? ''} · ${parsed.date}` },
      // The price is the price: no codes on a single class.
      allow_promotion_codes: false,
      expires_at: expires,
      return_url: `${base}${bookDonePath(sid)}?session_id={CHECKOUT_SESSION_ID}`,
    }, { idempotencyKey: `bayse-class-${purchase.id}-${purchase.stripe_checkout_id ?? 'first'}` });
    // Remember which checkout belongs to this purchase, so the buyer can carry on with it later.
    await admin.from('live_class_purchases').update({ stripe_checkout_id: checkout.id, expires_at: new Date(expires * 1000).toISOString() }).eq('id', purchase.id).eq('status', 'pending');
    if (!checkout.client_secret) return { error: 'failed' };
    return { clientSecret: checkout.client_secret };
  } catch (e) {
    console.error('[class] could not start checkout:', e instanceof Error ? e.message : e);
    return { error: 'failed' };
  }
}
