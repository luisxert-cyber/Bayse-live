import 'server-only';
import type Stripe from 'stripe';
import type { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/billing/stripe';
import { FREE_WEEK_FLAG, freeWeekTarget, nextPaymentDate, normaliseCode, rewardBlocked, type RewardSub } from '@/lib/billing/referral-math';

// Refer a friend, server side.
// 1. A visitor arrives through a member's link (/r/CODE) and the code is remembered in a cookie.
// 2. When they start the payment step, the link is tied to their account (claimReferral). Only people
//    who have never had a membership count, and nobody can refer themselves.
// 3. When their membership starts (Stripe says so), the member who referred them earns a free week:
//    the member's next payment is moved back 7 days in Stripe (applyFreeWeeks).
// Nothing here may ever break sign-up, payment or the webhook, so the public functions never throw.

type Admin = ReturnType<typeof createAdminClient>;
type SubRow = RewardSub & { id: string; stripe_subscription_id: string };

const LIVE = ['trialing', 'active', 'past_due'];
const iso = (unix: number | null | undefined) => (typeof unix === 'number' ? new Date(unix * 1000).toISOString() : null);

/** Ties a friend's account to the member whose link they used. True when the link now counts. */
export async function claimReferral(admin: Admin, friendId: string, rawCode: string | null | undefined): Promise<boolean> {
  try {
    const code = normaliseCode(rawCode);
    if (!code) return false;
    const { data: owner } = await admin.from('referral_codes').select('user_id').eq('code', code).maybeSingle();
    const referrerId = owner?.user_id as string | undefined;
    if (!referrerId || referrerId === friendId) return false;
    // New customers only: anyone who has had a membership before (even a cancelled trial) does not count.
    const { count } = await admin.from('subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', friendId);
    if ((count ?? 0) > 0) return false;
    // The first link a friend uses is the one that counts.
    const { error } = await admin.from('referrals').upsert({ referrer_id: referrerId, friend_id: friendId }, { onConflict: 'friend_id', ignoreDuplicates: true });
    if (error) throw error;
    return true;
  } catch (e) {
    console.error('[referral] could not save the referral:', e instanceof Error ? e.message.slice(0, 200) : e);
    return false;
  }
}

/**
 * Call after a membership has been written from Stripe. If this member was referred and their membership
 * has just started, the member who referred them earns a free week. Any free weeks this member is owed
 * themselves are added too (for example once an overdue payment has cleared).
 */
export async function afterMembershipChange(admin: Admin, userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    const { data: rows } = await admin.from('referrals').select('id, referrer_id, friend_id, joined_at, reward_status')
      .or(`and(friend_id.eq.${userId},joined_at.is.null),and(referrer_id.eq.${userId},reward_status.eq.pending)`);
    if (!rows?.length) return;
    const toApply = new Set<string>();
    for (const r of rows) {
      if (r.referrer_id === userId && r.reward_status === 'pending') toApply.add(userId);
      if (r.friend_id === userId && !r.joined_at) {
        // A real BAYSE Club membership (on trial or paying), not an unfinished checkout.
        const { data: sub } = await admin.from('subscriptions').select('id').eq('user_id', userId).in('status', ['trialing', 'active']).not('plan_id', 'is', null).limit(1).maybeSingle();
        if (!sub) continue;
        // Only the first caller moves it on, so the payment page and the webhook can both arrive at once.
        const { data: moved } = await admin.from('referrals').update({ joined_at: new Date().toISOString(), reward_status: 'pending' })
          .eq('id', r.id).is('joined_at', null).select('id');
        if (moved?.length) {
          await admin.from('audit_log').insert({ actor_id: userId, action: 'referral.friend_joined', entity: 'referrals', entity_id: r.id, detail: { referrer_id: r.referrer_id } });
        }
        toApply.add(r.referrer_id as string);
      }
    }
    for (const id of toApply) await applyFreeWeeks(admin, id);
  } catch (e) {
    console.error('[referral] could not process a membership change:', e instanceof Error ? e.message.slice(0, 200) : e);
  }
}

/**
 * Adds every free week a member is owed, one friend at a time, by moving their next Stripe payment back
 * 7 days each. Weeks that cannot be added yet (membership being cancelled, payment overdue, Stripe not
 * reachable) stay owed and are tried again the next time anything happens on the membership or the
 * member opens their Membership page. Returns how many were added.
 */
export async function applyFreeWeeks(admin: Admin, referrerId: string): Promise<number> {
  let locked = false;
  let added = 0;
  try {
    const { data: owed } = await admin.from('referrals').select('id, reward_to').eq('referrer_id', referrerId).eq('reward_status', 'pending').order('joined_at');
    if (!owed?.length) return 0;

    const { data: subRow } = await admin.from('subscriptions')
      .select('id, stripe_subscription_id, status, trial_end, current_period_end, cancel_at_period_end, cancel_at')
      .eq('user_id', referrerId).in('status', LIVE).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const sub = subRow as SubRow | null;
    const blocked = rewardBlocked(sub);
    if (blocked || !sub) {
      await admin.from('referrals').update({ last_error: blocked ?? 'no_membership' }).eq('referrer_id', referrerId).eq('reward_status', 'pending');
      return 0;
    }

    const { data: got } = await admin.rpc('referral_lock', { p_user: referrerId });
    if (got !== true) return 0; // Another request is adding this member's weeks right now.
    locked = true;

    const stripe = await getStripe();
    // What BAYSE holds, kept up to date as each week is added, in case Stripe cannot be read.
    let known: RewardSub = { ...sub };
    for (const row of owed) {
      try {
        let paying = known.status === 'active';
        let next = nextPaymentDate(known);
        try {
          const live = await stripe.subscriptions.retrieve(sub.stripe_subscription_id) as unknown as Stripe.Subscription & { current_period_end?: number | null };
          const flagged = live.metadata?.[FREE_WEEK_FLAG] === '1';
          const fromStripe: RewardSub = {
            status: live.status,
            trial_end: iso(live.trial_end),
            current_period_end: iso(live.current_period_end ?? live.items?.data?.[0]?.current_period_end),
            cancel_at_period_end: Boolean(live.cancel_at_period_end),
            cancel_at: iso(live.cancel_at),
          };
          // A paying member in an earlier free week shows in Stripe as trialing: still a paying member.
          const stripeBlocked = rewardBlocked(fromStripe);
          if (stripeBlocked) throw new Blocked(stripeBlocked);
          paying = live.status === 'active' || flagged;
          next = nextPaymentDate(fromStripe) ?? next;
        } catch (e) {
          if (e instanceof Blocked) throw e;
          // Some Stripe keys cannot read subscriptions. BAYSE's own record is used instead.
        }
        if (!next) throw new Error('no next payment date');

        const { target, alreadyApplied } = freeWeekTarget(next, row.reward_to as string | null);
        if (!alreadyApplied) {
          // The date is saved before Stripe is told, so a retry moves to this same date and never adds a second week.
          if (row.reward_to !== target) {
            const { error } = await admin.from('referrals').update({ reward_from: next, reward_to: target, stripe_subscription_id: sub.stripe_subscription_id }).eq('id', row.id).eq('reward_status', 'pending');
            if (error) throw error;
          }
          await stripe.subscriptions.update(sub.stripe_subscription_id, {
            trial_end: Math.floor(new Date(target).getTime() / 1000),
            // Nothing is charged or refunded for the change: the next full payment simply moves to the new date.
            proration_behavior: 'none',
            ...(paying ? { metadata: { [FREE_WEEK_FLAG]: '1' } } : {}),
          });
        }
        // Shown straight away; Stripe's own confirmation follows through the webhook.
        await admin.from('subscriptions').update(paying ? { current_period_end: target } : { trial_end: target, current_period_end: target }).eq('id', sub.id);
        known = paying ? { ...known, status: 'active', current_period_end: target } : { ...known, trial_end: target, current_period_end: target };

        const { data: done } = await admin.from('referrals').update({ reward_status: 'applied', reward_applied_at: new Date().toISOString(), reward_to: target, last_error: null })
          .eq('id', row.id).eq('reward_status', 'pending').select('id');
        if (done?.length) {
          added += 1;
          await admin.from('audit_log').insert({ actor_id: null, action: 'referral.free_week_added', entity: 'referrals', entity_id: row.id, detail: { referrer_id: referrerId, next_payment_from: next, next_payment_to: target } });
        }
      } catch (e) {
        const message = e instanceof Blocked ? e.reason : e instanceof Error ? e.message.slice(0, 300) : String(e);
        console.error('[referral] free week not added yet:', message);
        await admin.from('referrals').update({ last_error: message }).eq('id', row.id).eq('reward_status', 'pending');
        break; // Weeks are added in order. The rest wait with this one.
      }
    }
  } catch (e) {
    console.error('[referral] could not add free weeks:', e instanceof Error ? e.message.slice(0, 200) : e);
  } finally {
    if (locked) await admin.from('referral_codes').update({ applying_until: null }).eq('user_id', referrerId);
  }
  return added;
}

class Blocked extends Error {
  constructor(public reason: string) { super(reason); }
}
