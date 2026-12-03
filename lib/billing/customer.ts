import 'server-only';
import type Stripe from 'stripe';
import type { createAdminClient } from '@/lib/supabase/admin';

type Admin = ReturnType<typeof createAdminClient>;

/**
 * The account's Stripe Customer, created once and reused for every membership and single-class payment, so
 * Stripe holds one payment history per member. Safe when two requests arrive together: Stripe is asked with
 * the same idempotency key, so both get the same customer.
 */
export async function ensureStripeCustomer(stripe: Stripe, admin: Admin, userId: string, email: string | undefined): Promise<string> {
  const { data } = await admin.from('stripe_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  if (data?.stripe_customer_id) return data.stripe_customer_id as string;
  const params: Stripe.CustomerCreateParams = { ...(email ? { email } : {}), metadata: { bayse_user_id: userId } };
  let customer: Stripe.Customer;
  try {
    customer = await stripe.customers.create(params, { idempotencyKey: `bayse-club-customer-${userId}` });
  } catch {
    // The key was used with different details (an email changed inside 24 hours). Create without it.
    customer = await stripe.customers.create(params);
  }
  const { error } = await admin.from('stripe_customers').upsert({ user_id: userId, stripe_customer_id: customer.id }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (error) throw error;
  // If another request saved a customer first, that one is the account's customer.
  const { data: saved } = await admin.from('stripe_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  return (saved?.stripe_customer_id as string | undefined) ?? customer.id;
}
