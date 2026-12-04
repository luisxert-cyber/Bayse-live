import 'server-only';
import { createHash } from 'node:crypto';
import type Stripe from 'stripe';
import type { createAdminClient } from '@/lib/supabase/admin';
import { isSellablePlan } from '@/lib/billing/offer-math';

// Which Stripe customer portal a member is sent to. The portal is Stripe's own page, so the only way to control
// what a member can switch to there is the portal configuration. This builds that configuration from the same
// approved list checkout uses: active, standard-audience prices of plans that are on sale. BAYSE Black is not
// in it, so nobody can move onto Black from the portal, and studio member prices are not in it either (those
// depend on a verified studio link, which only checkout checks).
//
// The configuration is found again by a fingerprint of that price list, so one is created the first time the
// list changes (for example when the annual prices are mapped) and reused after that. Everything else in it
// (card update, invoices, cancelling) is copied from the account's default portal configuration, so nothing a
// member could already do there changes.
//
// STRIPE_PORTAL_CONFIGURATION (a bpc_… id) overrides all of this, if BAYSE would rather manage it by hand.

type Admin = ReturnType<typeof createAdminClient>;
type PriceRow = { stripe_price_id: string | null; audience: string | null; plans: { key: string; sellable: boolean | null } | null };

const META_KEY = 'bayse_club_offer';

/**
 * The standard prices a member may switch between, as Stripe price ids. Only prices in the currency the member
 * already pays in: a membership cannot change currency, so someone paying in pounds is offered the pound prices
 * and someone paying in euros the euro prices. For pounds this is the same list as before euro prices existed.
 */
export async function switchablePriceIds(admin: Admin, currency = 'gbp'): Promise<string[]> {
  const { data } = await admin.from('prices').select('stripe_price_id, audience, plans(key, sellable)').eq('active', true).eq('currency', currency);
  return ((data ?? []) as unknown as PriceRow[])
    .filter((p) => p.stripe_price_id && p.audience !== 'studio' && isSellablePlan(p.plans?.key, p.plans?.sellable))
    .map((p) => p.stripe_price_id as string)
    .sort();
}

/**
 * The portal configuration to use, or undefined to use the account default.
 * `allowSwitch` is true for a member on a standard price of a plan that is on sale, or a legacy Black member
 * (who may move to Foundation or Inner Circle but not back). It is false for studio member prices.
 */
export async function portalConfiguration(stripe: Stripe, admin: Admin, allowSwitch: boolean, siteUrl: string, currency = 'gbp'): Promise<string | undefined> {
  const fixed = (process.env.STRIPE_PORTAL_CONFIGURATION ?? '').trim();
  if (/^bpc_[A-Za-z0-9]+$/.test(fixed)) return fixed;
  try {
    const priceIds = allowSwitch ? await switchablePriceIds(admin, currency) : [];
    const fingerprint = createHash('sha256').update(allowSwitch ? priceIds.join(',') : 'manage-only').digest('hex').slice(0, 40);

    const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
    const found = existing.data.find((c) => c.metadata?.[META_KEY] === fingerprint);
    if (found) return found.id;

    // Group the prices by their Stripe product: that is how the portal lists what can be switched to.
    const products = new Map<string, string[]>();
    for (const id of priceIds) {
      const price = await stripe.prices.retrieve(id);
      if (!price.active) continue;
      const product = typeof price.product === 'string' ? price.product : price.product.id;
      products.set(product, [...(products.get(product) ?? []), id]);
    }
    const canSwitch = allowSwitch && products.size > 0;

    const base = existing.data.find((c) => c.is_default) ?? (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 })).data[0];
    const f = base?.features;
    const created = await stripe.billingPortal.configurations.create({
      business_profile: {
        ...(base?.business_profile.headline ? { headline: base.business_profile.headline } : {}),
        privacy_policy_url: base?.business_profile.privacy_policy_url ?? `${siteUrl}/privacy`,
        terms_of_service_url: base?.business_profile.terms_of_service_url ?? `${siteUrl}/terms`,
      },
      features: {
        invoice_history: { enabled: f?.invoice_history.enabled ?? true },
        payment_method_update: { enabled: f?.payment_method_update.enabled ?? true },
        // Cancelling stays exactly as the account has it today (the app has its own "Cancel membership" too).
        subscription_cancel: f?.subscription_cancel.enabled
          ? { enabled: true, mode: f.subscription_cancel.mode, proration_behavior: f.subscription_cancel.proration_behavior }
          : { enabled: false },
        subscription_update: canSwitch
          ? {
              enabled: true,
              default_allowed_updates: ['price'],
              // Moving between every 28 days and annual starts a new period: Stripe credits the time already paid for.
              proration_behavior: 'create_prorations',
              products: [...products].map(([product, prices]) => ({ product, prices })),
            }
          : { enabled: false },
      },
      metadata: { [META_KEY]: fingerprint, bayse_club: allowSwitch ? 'switch' : 'manage-only' },
    });
    return created.id;
  } catch (e) {
    console.error('[portal] could not prepare the portal configuration, using the account default:', e instanceof Error ? e.message.slice(0, 200) : e);
    return undefined;
  }
}
