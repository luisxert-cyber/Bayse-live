import 'server-only';
import type Stripe from 'stripe';
import { cookies } from 'next/headers';
import type { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/billing/stripe-map';
import { parseSessionId } from '@/lib/live/session';
import { CLASS_COOKIE, bookPath, checkoutOutcome, paymentIntentId, type CheckoutLike } from '@/lib/live/drop-in';
import { sendMemberEmail } from '@/lib/email/member';
import { londonWallClockIso } from '@/lib/email/templates';

// Single live class, server side: what happens to a purchase when Stripe reports on its Checkout Session.
// Used by the signed webhook and by the return page (so the booking shows straight away). Both call the same
// database function, which locks the purchase and is safe to repeat, so retries, refreshes and several tabs
// can never book or charge twice. Nothing here trusts the browser: the purchase id comes from the Checkout
// Session's metadata, which only the server sets, and Stripe's amount and currency are checked in the database.

type Admin = ReturnType<typeof createAdminClient>;

export type Settlement = 'booked' | 'confirming' | 'refund_due' | 'refunded' | 'expired' | 'ignored';

async function sendDropInBookingEmail(admin: Admin, purchaseId: string) {
  const { data: purchase } = await admin.from('live_class_purchases').select('user_id, class_id, class_date').eq('id', purchaseId).maybeSingle();
  if (!purchase) return;
  const { data: cls } = await admin.from('live_classes').select('name, minutes, starts_at').eq('id', purchase.class_id).maybeSingle();
  if (!cls) return;
  await sendMemberEmail({
    userId: purchase.user_id as string,
    kind: 'live_booking',
    dedupeKey: `drop-in:${purchaseId}`,
    data: { className: cls.name as string, minutes: cls.minutes as number, startsAt: londonWallClockIso(String(purchase.class_date), String(cls.starts_at)) },
  });
}

/** Applies a Checkout Session to its purchase. `event` is the Stripe event type when called from the webhook. */
export async function settleClassCheckout(admin: Admin, session: CheckoutLike, event?: string): Promise<Settlement> {
  const purchaseId = session.metadata?.live_class_purchase_id;
  if (session.mode !== 'payment' || !isUuid(purchaseId)) return 'ignored';

  // A delayed payment method that failed in the end: the checkout is closed and the place was never given.
  if (event === 'checkout.session.async_payment_failed') {
    await admin.from('live_class_purchases').update({ status: 'failed', note: 'Payment failed' }).eq('id', purchaseId).eq('status', 'pending').eq('stripe_checkout_id', session.id);
    return 'expired';
  }

  const outcome = checkoutOutcome(session);
  if (outcome === 'fulfil') {
    const { data, error } = await admin.rpc('live_class_purchase_fulfil', {
      p_purchase: purchaseId,
      p_checkout: session.id,
      p_payment_intent: paymentIntentId(session),
      p_amount: session.amount_total ?? null,
      p_currency: session.currency ?? null,
    });
    if (error) throw new Error(`Could not record a single class payment: ${error.message}`);
    if (data === 'refund_due') {
      await admin.from('audit_log').insert({ actor_id: null, action: 'live_class.refund_due', entity: 'live_class_purchases', entity_id: purchaseId, detail: { checkout: session.id } });
    }
    if (data === 'booked') await sendDropInBookingEmail(admin, purchaseId);
    return data === 'booked' || data === 'refund_due' || data === 'refunded' ? data : 'ignored';
  }
  if (outcome === 'wait') return 'confirming';
  if (outcome === 'close') {
    // Only if this is still the purchase's current checkout: a newer one may already be open for it.
    await admin.from('live_class_purchases').update({ status: 'expired' }).eq('id', purchaseId).eq('status', 'pending').eq('stripe_checkout_id', session.id);
    return 'expired';
  }
  return 'ignored';
}

/** Stripe has refunded a payment in full. True when it was a single class and the place has been given up. */
export async function refundClassPayment(admin: Admin, charge: Stripe.Charge): Promise<boolean> {
  const pi = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
  if (!pi || !charge.refunded) return false;
  const { data, error } = await admin.rpc('live_class_purchase_refunded', { p_payment_intent: pi });
  if (error) throw new Error(`Could not record a single class refund: ${error.message}`);
  return data === true;
}

/**
 * Where someone goes once they have an account: back to the class they chose on the website, if they chose
 * one, otherwise the membership step. The class is remembered in a cookie through sign-in or sign-up.
 */
export async function afterAccountPath(fallback: string): Promise<string> {
  try {
    const raw = (await cookies()).get(CLASS_COOKIE)?.value;
    const session = parseSessionId(raw);
    if (session && raw) return bookPath(raw);
  } catch { /* no cookies in this context */ }
  return fallback;
}
