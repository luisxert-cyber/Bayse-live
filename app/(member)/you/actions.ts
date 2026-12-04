'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/billing/stripe';
import { portalConfiguration } from '@/lib/billing/portal';
import { tx } from '@/lib/i18n/translate';

export type YouState = { error?: string; ok?: string } | undefined;

async function me() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in?next=/you');
  return { supabase, user };
}

const ProfileSchema = z.object({
  first_name: z.string().trim().min(1).max(60),
  display_name: z.string().trim().min(2).max(40).regex(/^[\p{L}\p{N} .'_-]+$/u),
});

export async function updateProfile(_prev: YouState, form: FormData): Promise<YouState> {
  const parsed = ProfileSchema.safeParse({ first_name: form.get('first_name'), display_name: form.get('display_name') });
  if (!parsed.success) return { error: tx('Please check your name and display name (letters, numbers and spaces).') };
  const { supabase, user } = await me();
  const { error } = await supabase.from('profiles').update(parsed.data).eq('id', user.id);
  if (error) return { error: tx('We could not save your changes.') };
  revalidatePath('/you');
  return { ok: tx('Saved.') };
}

/**
 * Opens Stripe's customer portal: update card, see invoices, change membership, cancel. Cancelling is never blocked.
 * This is the one place a member changes an existing membership, including switching between paying every
 * 28 days and annually (the "switch" button opens the portal straight on that step).
 * What they can switch to is limited by the portal configuration built from the prices on sale
 * (lib/billing/portal.ts): Foundation and Inner Circle, never BAYSE Black. Members on a studio member price can
 * manage their card and invoices there but not switch price, because that price depends on their studio link.
 */
export async function openBillingPortal(form?: FormData) {
  const { user } = await me();
  const admin = createAdminClient();
  const { data: c } = await admin.from('stripe_customers').select('stripe_customer_id').eq('user_id', user.id).maybeSingle();
  if (!c) redirect('/you/membership?error=no_customer');
  const { data: sub } = await admin.from('subscriptions').select('stripe_subscription_id, cancel_at_period_end, cancel_at, prices(audience, currency)')
    .eq('user_id', user.id).in('status', ['trialing', 'active', 'past_due']).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const onPrice = sub?.prices as unknown as { audience?: string; currency?: string } | null;
  const onStudioPrice = onPrice?.audience === 'studio';
  // The currency this membership is paid in: the portal only offers switches within it.
  const paidIn = onPrice?.currency === 'eur' ? 'eur' : 'gbp';
  const allowSwitch = Boolean(sub) && !onStudioPrice;
  const wantsSwitch = form?.get('flow') === 'switch' && allowSwitch && !sub?.cancel_at_period_end && !sub?.cancel_at;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const site = `${h.get('x-forwarded-proto') ?? 'https'}://${host}`;
  let url: string | null = null;
  try {
    const stripe = await getStripe();
    const configuration = await portalConfiguration(stripe, admin, allowSwitch, site, paidIn);
    const base = { customer: c.stripe_customer_id as string, return_url: `${site}/you/membership`, ...(configuration ? { configuration } : {}) };
    if (wantsSwitch && configuration && sub) {
      try {
        // Straight to "update membership" for their subscription. If Stripe refuses (nothing to switch to yet), the plain portal opens.
        url = (await stripe.billingPortal.sessions.create({ ...base, flow_data: { type: 'subscription_update', subscription_update: { subscription: sub.stripe_subscription_id as string } } })).url;
      } catch (e) {
        console.warn('[portal] could not open the switch step:', e instanceof Error ? e.message.slice(0, 160) : e);
      }
    }
    url ??= (await stripe.billingPortal.sessions.create(base)).url;
  } catch (e) {
    console.error('[portal] failed', e instanceof Error ? e.message : e);
  }
  redirect(url ?? '/you/membership?error=portal');
}

const Purpose = z.enum(['wellness_data', 'dietary_needs', 'marketing_email', 'celebrations', 'share_wellness_with_coach']);

/** Withdrawing consent is a new record; the database then deletes the data it covered. */
export async function withdrawConsent(form: FormData) {
  const purpose = Purpose.safeParse(form.get('purpose'));
  if (!purpose.success) redirect('/you/privacy');
  const { supabase, user } = await me();
  await supabase.from('consent_records').insert({ user_id: user.id, purpose: purpose.data, version: 'v1-2026-11', granted: false });
  revalidatePath('/you/privacy');
  redirect('/you/privacy?withdrawn=1');
}

/** Permanently deletes the account and everything linked to it (cascades). Stripe subscriptions are cancelled first. */
export async function deleteAccount(_prev: YouState, form: FormData): Promise<YouState> {
  if (String(form.get('confirm') ?? '').trim().toUpperCase() !== 'DELETE') return { error: tx('Type DELETE to confirm.') };
  const { supabase, user } = await me();
  const admin = createAdminClient();
  const { data: subs } = await admin.from('subscriptions').select('stripe_subscription_id').eq('user_id', user.id).in('status', ['trialing', 'active', 'past_due', 'unpaid', 'paused']);
  if (subs?.length) {
    try {
      const stripe = await getStripe();
      for (const s of subs) await stripe.subscriptions.cancel(s.stripe_subscription_id);
    } catch (e) {
      console.error('[delete] stripe cancel failed', e instanceof Error ? e.message : e);
      return { error: tx('We could not cancel your subscription automatically, so nothing was deleted. Please contact us and we will do it for you.') };
    }
  }
  await admin.from('audit_log').insert({ actor_id: user.id, action: 'delete', entity: 'account', entity_id: user.id, detail: {} });
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: tx('We could not delete your account. Please contact us.') };
  await supabase.auth.signOut();
  redirect('/?deleted=1');
}
