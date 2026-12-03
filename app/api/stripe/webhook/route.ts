import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/billing/stripe';
import { stripeEnv } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { HANDLED_EVENTS, isUuid, type StripeSubscriptionLike } from '@/lib/billing/stripe-map';
import { afterMembershipChange } from '@/lib/billing/referrals';
import { upsertSubscription, grantCreditForInvoice, grantCreditFromRecord, invoiceIsBayseClub, invoiceSubscriptionId, endDuplicateTrial } from '@/lib/billing/sync';
import { settleClassCheckout, refundClassPayment } from '@/lib/live/drop-in-server';
import type { CheckoutLike } from '@/lib/live/drop-in';

// Stripe -> BAYSE. Every event is verified with the webhook signing secret, recorded once
// (idempotent on event id), then turned into subscription rows. Entitlements follow
// automatically through database triggers. Returning 500 makes Stripe retry.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let stripe: Stripe;
  let secret: string;
  try {
    stripe = await getStripe();
    secret = stripeEnv().webhookSecret;
  } catch (e) {
    console.error('[stripe] not configured:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
  }

  const signature = req.headers.get('stripe-signature');
  if (!signature) return NextResponse.json({ error: 'Missing signature' }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const admin = createAdminClient();

  // Idempotency: first writer wins. A replay of a processed event is acknowledged and skipped.
  const { data: seen } = await admin.from('stripe_events').select('processed_at').eq('id', event.id).maybeSingle();
  if (seen?.processed_at) return NextResponse.json({ received: true, duplicate: true });
  if (!seen) await admin.from('stripe_events').insert({ id: event.id, type: event.type });

  if (!HANDLED_EVENTS.has(event.type)) {
    await admin.from('stripe_events').update({ processed_at: new Date().toISOString() }).eq('id', event.id);
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id ?? session.metadata?.bayse_user_id ?? null;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
        if (isUuid(userId) && customerId) {
          await admin.from('stripe_customers').upsert({ user_id: userId, stripe_customer_id: customerId }, { onConflict: 'user_id' });
        }
        // One-off 1-to-1 payment: only a paid Checkout marks the session paid. If the session was
        // cancelled or declined while the member was paying, the money is flagged for refund.
        // Single live class: only a paid Checkout books the place. The amount and currency are checked against
        // the server's own purchase record, and a repeat of this event changes nothing.
        if (session.mode === 'payment' && session.metadata?.live_class_purchase_id) {
          await settleClassCheckout(admin, session as unknown as CheckoutLike, event.type);
          break;
        }
        const privateId = session.metadata?.private_session_id;
        if (session.mode === 'payment' && isUuid(privateId) && session.payment_status === 'paid') {
          const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null;
          const { data: ps } = await admin.from('private_sessions').select('id, status, payment, member_id').eq('id', privateId).maybeSingle();
          if (ps && ps.member_id === userId && ps.payment === 'unpaid') {
            const live = ['requested', 'confirmed'].includes(ps.status);
            await admin.from('private_sessions').update({ payment: live ? 'paid' : 'refund_due', stripe_payment_intent: pi, stripe_checkout_id: session.id }).eq('id', ps.id).eq('payment', 'unpaid');
          }
          break;
        }
        const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (subId) {
          // The membership itself arrives in customer.subscription.created. Asking Stripe for it here is a
          // second route to the same record, so if that is refused and the record exists, this event is done.
          try {
            const sub = await stripe.subscriptions.retrieve(subId);
            const memberId = await upsertSubscription(admin, sub as unknown as StripeSubscriptionLike);
            // Refer a friend: a friend's new membership earns the member who referred them a free week.
            await afterMembershipChange(admin, memberId);
          } catch (e) {
            const { data: have } = await admin.from('subscriptions').select('id').eq('stripe_subscription_id', subId).maybeSingle();
            if (!have) throw e;
            console.warn('[stripe] could not read the subscription for a finished checkout; it was already recorded:', e instanceof Error ? e.message.slice(0, 120) : e);
          }
        }
        break;
      }
      case 'checkout.session.async_payment_succeeded':
      case 'checkout.session.async_payment_failed':
      case 'checkout.session.expired': {
        // Single live class: a payment confirmed after checkout books the place; one that failed, or a checkout
        // left unfinished, closes the purchase. Sessions for anything else are left alone.
        await settleClassCheckout(admin, event.data.object as unknown as CheckoutLike, event.type);
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
      case 'customer.subscription.paused':
      case 'customer.subscription.resumed': {
        const memberId = await upsertSubscription(admin, event.data.object as unknown as StripeSubscriptionLike);
        // One trial and one membership per account: a second free trial started alongside a running membership
        // (two checkouts finished at once) is ended straight away, before anything is charged.
        if (event.type === 'customer.subscription.created') await endDuplicateTrial(stripe, admin, memberId, event.data.object as unknown as StripeSubscriptionLike);
        // Refer a friend: a friend's new membership earns the member who referred them a free week, and
        // any week this member is still owed is added. Never fails the event.
        if (event.type !== 'customer.subscription.deleted' && event.type !== 'customer.subscription.paused') await afterMembershipChange(admin, memberId);
        break;
      }
      case 'charge.refunded': {
        // A refund made in Stripe for a 1-to-1 marks it refunded (once; repeats change nothing).
        const charge = event.data.object as Stripe.Charge;
        const pi = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
        if (pi && charge.refunded) await admin.from('private_sessions').update({ payment: 'refunded' }).eq('stripe_payment_intent', pi).in('payment', ['paid', 'refund_due']);
        // A refunded single live class gives up its place.
        await refundClassPayment(admin, charge);
        break;
      }
      case 'invoice.paid': {
        // BAYSE Black: one private-session credit for each paid billing month.
        const invoice = event.data.object as unknown as Parameters<typeof grantCreditForInvoice>[1];
        const subId = invoiceSubscriptionId(invoice);
        // Invoices for other products on the same Stripe account are acknowledged and left alone.
        if (subId && (await invoiceIsBayseClub(admin, invoice)) !== false) {
          // First from BAYSE's own record of the membership; Stripe is only asked when that is not there yet.
          const fromRecord = await grantCreditFromRecord(admin, invoice, subId);
          if (fromRecord === 'unknown') {
            const sub = await stripe.subscriptions.retrieve(subId);
            await grantCreditForInvoice(admin, invoice, sub as unknown as StripeSubscriptionLike);
          }
        }
        break;
      }
      case 'invoice.payment_failed':
        // Status moves to past_due through customer.subscription.updated. A reminder email is added with the email provider (Phase 3).
        break;
    }
    await admin.from('stripe_events').update({ processed_at: new Date().toISOString(), error: null }).eq('id', event.id);
    return NextResponse.json({ received: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`[stripe] ${event.type} ${event.id} failed:`, message);
    await admin.from('stripe_events').update({ error: message.slice(0, 500) }).eq('id', event.id);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
