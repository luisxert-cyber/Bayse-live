import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { loadMember, fmtDateY } from '@/lib/data/member';
import { HTML_LANG } from '@/lib/i18n/config';
import { rich } from '@/lib/i18n/rich';
import { money, isCurrency } from '@/lib/billing/currency';
import { Card, Notice, buttonClass } from '@/components/ui';
import { openBillingPortal } from '../actions';
import { requestStudioLink, redeemStudioCode } from './actions';
import { createClient } from '@/lib/supabase/server';
import { formatPence } from '@/lib/types';
import { createAdminClient } from '@/lib/supabase/admin';
import { applyFreeWeeks } from '@/lib/billing/referrals';
import { referralLink } from '@/lib/billing/referral-math';
import { siteOrigin } from '@/lib/supabase/link';
import { ReferFriend } from '@/components/you/ReferFriend';
import { getStripe } from '@/lib/billing/stripe';
import { INTERVAL_LABEL, billedText, isSellablePlan } from '@/lib/billing/offer-math';
import { nextPaymentFromPreview, nextPaymentFromRecord, type NextPayment } from '@/lib/billing/next-payment';
import { tx } from '@/lib/i18n/translate';
import { getI18n } from '@/lib/i18n/server';

type StudioLink = { status: string; tier: string; verified_until: string | null; ended_at: string | null; studios: { name: string } | null };
const NOTICE_DAYS = 28;
const CODE_MSG: Record<string, string> = {
  invalid: tx('That code was not recognised. Check it and try again: codes look like BOLT-AB12CD34.'),
  used: tx('That code has already been used. Ask your studio team for a new one.'),
  expired: tx('That code has expired. Ask your studio team for a new one.'),
  already: tx('Your studio membership is already linked to this account.'),
  slow_down: tx('Too many tries. Please wait an hour and try again, or ask your studio team.'),
  failed: tx('We could not check that code just now. Please try again.'),
};
type Billing = {
  stripe_subscription_id: string; status: string; trial_end: string | null; current_period_end: string | null; cancel_at_period_end: boolean; cancel_at: string | null;
  plan_id: string | null; plans: { key: string; name: string; sellable: boolean | null } | null;
  prices: { amount_pence: number; currency: string; billing_interval: string; audience: string | null } | null;
};
type Friend = { friend_name: string; joined_at: string; reward_status: string; reward_to: string | null };
const addDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Membership') };
}
export const dynamic = 'force-dynamic';

const STATUS: Record<string, string> = {
  trialing: tx('Free trial'), active: tx('Active'), past_due: tx('Payment overdue'), unpaid: tx('Unpaid'), canceled: tx('Cancelled'),
  incomplete: tx('Not completed'), incomplete_expired: tx('Expired'), paused: tx('Paused'),
};

export default async function Membership({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const user = await requireUser('/you/membership');
  const supabase = await createClient();
  // Refer a friend: a free week that could not be added when the friend joined is tried again here,
  // before the membership is read, so the dates below are already the new ones.
  const { count: owed } = await supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', user.id).eq('reward_status', 'pending');
  if ((owed ?? 0) > 0) {
    try { await applyFreeWeeks(createAdminClient(), user.id); } catch (e) { console.error('[membership] free weeks:', e instanceof Error ? e.message : e); }
  }
  const m = await loadMember(user.id);
  const [{ data: eligibleRaw }, { data: linkRows }, { data: studios }, { data: studioPrices }, { data: mySub }] = await Promise.all([
    supabase.rpc('studio_price_eligible'),
    supabase.from('studio_memberships').select('status, tier, verified_until, ended_at, studios(name)').eq('user_id', user.id).order('requested_at', { ascending: false }),
    supabase.from('studios').select('id, name').eq('status', 'open').order('name'),
    supabase.from('prices').select('amount_pence, currency, audience, plans(key, name)').eq('active', true).eq('audience', 'studio').order('amount_pence'),
    supabase.from('subscriptions').select('status, prices(audience)').eq('user_id', user.id).in('status', ['trialing', 'active', 'past_due']).limit(1).maybeSingle(),
  ]);
  const studioMember = eligibleRaw === true;
  const links = (linkRows ?? []) as unknown as StudioLink[];
  const pending = links.find((l) => l.status === 'pending') ?? null;
  const ended = links.find((l) => l.status === 'ended' && l.ended_at) ?? null;
  const offers = (studioPrices ?? []) as unknown as Array<{ amount_pence: number; currency: string; plans: { key: string; name: string } | null }>;
  const onStudioPrice = (mySub?.prices as unknown as { audience?: string } | null)?.audience === 'studio';
  const returning = Boolean(m.subscription);
  // A finished membership (cancelled, expired) is shown like no membership, with a way back in.
  const s = m.subscription && !['canceled', 'incomplete', 'incomplete_expired'].includes(m.subscription.status) ? m.subscription : null;
  const ending = s ? (s.cancel_at ?? (s.cancel_at_period_end ? s.current_period_end : null)) : null;
  const { data: openRequest } = await supabase.from('cancellation_requests').select('id').eq('user_id', user.id).eq('status', 'pending').limit(1).maybeSingle();
  const cancelRequested = Boolean(openRequest);
  const liveSub = Boolean(s && ['trialing', 'active', 'past_due'].includes(s.status));

  // Billing details for the running membership: the price it is really on (read with the server's key, so a
  // legacy BAYSE Black price that is no longer on sale is still recognised) and what Stripe will take next.
  const admin = createAdminClient();
  let bill: Billing | null = null;
  let next: NextPayment | null = null;
  let switchTo: { interval: 'year' | '28_days'; amount_pence: number } | null = null;
  if (liveSub) {
    const { data } = await admin.from('subscriptions')
      .select('stripe_subscription_id, status, trial_end, current_period_end, cancel_at_period_end, cancel_at, plan_id, plans(key, name, sellable), prices(amount_pence, currency, billing_interval, audience)')
      .eq('user_id', user.id).in('status', ['trialing', 'active', 'past_due']).order('created_at', { ascending: false }).limit(1).maybeSingle();
    bill = data as unknown as Billing | null;
  }
  if (bill) {
    try {
      // Stripe's own preview of the next invoice: the actual amount (codes and credits included) and date.
      const preview = await (await getStripe()).invoices.createPreview({ subscription: bill.stripe_subscription_id });
      next = nextPaymentFromPreview(preview);
    } catch {
      // No upcoming invoice (cancelled to end with this period), or Stripe could not be read: BAYSE's record is used.
      next = nextPaymentFromRecord(bill, bill.prices);
    }
    // The same membership on the other billing interval, if it is on sale. Studio member prices are every 28 days only.
    const from = bill.prices;
    if (from && from.audience !== 'studio' && bill.plan_id && isSellablePlan(bill.plans?.key, bill.plans?.sellable) && (from.billing_interval === 'year' || from.billing_interval === '28_days')) {
      const other = from.billing_interval === 'year' ? '28_days' : 'year';
      const { data: sibling } = await admin.from('prices').select('amount_pence').eq('plan_id', bill.plan_id).eq('audience', 'standard').eq('currency', from.currency ?? 'gbp').eq('billing_interval', other).eq('active', true).not('stripe_price_id', 'is', null).limit(1).maybeSingle();
      if (sibling) switchTo = { interval: other, amount_pence: sibling.amount_pence as number };
    }
  }
  // Dates in the member's language; money in the currency the membership is paid in.
  const fmtDate = (iso: string) => fmtDateY(iso, new Date(), HTML_LANG[locale]);
  const cur = isCurrency(bill?.prices?.currency) ? bill.prices.currency : 'gbp';
  const pay = (minor: number) => money(minor, cur, locale);
  const legacy = Boolean(bill?.plans && !isSellablePlan(bill.plans.key, bill.plans.sellable));
  let refCode: unknown = null;
  let friends: Friend[] = [];
  if (liveSub) {
    const [code, list] = await Promise.all([supabase.rpc('my_referral_code'), supabase.rpc('my_referrals')]);
    refCode = code.data;
    friends = (list.data ?? []) as unknown as Friend[];
  }
  const shareLink = typeof refCode === 'string' && refCode ? referralLink(await siteOrigin(), refCode) : null;
  const weeksAdded = friends.filter((f) => f.reward_status === 'applied').length;
  const weeksWaiting = friends.length - weeksAdded;
  return (
    <main className="page space-y-5">
      <Link href="/you" className="text-sm text-muted hover:text-ink">{t('← You')}</Link>
      <h1 className="text-xl font-semibold">{t('Membership and billing')}</h1>
      {sp.cancel === 'done' && <Notice tone="success" title={t('Membership cancelled')}>{t('It is confirmed below, with the date it ends.')}</Notice>}
      {sp.cancel === 'received' && <Notice tone="success" title={t('Cancellation received')}>{t('We have your cancellation and will confirm it shortly. You do not need to do anything else.')}</Notice>}
      {sp.cancel === 'already' && <Notice>{t('Your membership is already cancelled.')}</Notice>}
      {sp.error === 'portal' && <Notice tone="error">{t('We could not open billing right now. Please try again. To cancel, use “Cancel membership” below: it does not need this.')}</Notice>}
      {sp.error === 'no_customer' && <Notice>{t('You do not have a paid membership yet.')}</Notice>}
      {sp.already && <Notice>{t('You already have an active membership.')}</Notice>}
      {sp.studio === 'requested' && <Notice tone="success" title={t('Request sent')}>{t('Your studio will confirm your membership. Your included access and member prices switch on as soon as they do.')}</Notice>}
      {sp.studio === 'exists' && <Notice>{t('You have already asked to link that studio. If it has been a while, speak to your studio team.')}</Notice>}
      {sp.code === 'ok' && <Notice tone="success" title={t('Code accepted')}>{t('Your studio membership is linked. BAYSE Foundation is now included free, and Inner Circle is at the studio member price.')}</Notice>}
      {sp.code && sp.code !== 'ok' && <Notice tone="error">{t(CODE_MSG[sp.code] ?? CODE_MSG.failed)}</Notice>}
      {(sp.studio === 'invalid' || sp.studio === 'failed') && <Notice tone="error">{t('We could not send that request. Please choose your studio and membership and try again.')}</Notice>}

      {studioMember && (
        <Card className="border-ink">
          <p className="eyebrow">{t('BAYSE studio member')}</p>
          <h2 className="mt-1 text-lg font-semibold">{t('Your BAYSE Studio Membership Includes BAYSE Club')}</h2>
          <p className="mt-2 text-sm text-muted">{t('Enjoy your complimentary Foundation membership: the workout builder and the community. Add on-demand classes, live classes, your personal plan, nutrition and progress with Inner Circle at half price.')}</p>
          {!s && offers.length > 0 && (
            <div className="mt-4 space-y-3 border-t border-stone pt-4">
              <p className="eyebrow">{t('Upgrade options · 50% studio member discount')}</p>
              {offers.map((o) => (
                <div key={o.plans?.key} className="text-sm">
                  <p className="font-medium">{t('Upgrade to {plan} — {price} / 28 days', { plan: (o.plans?.name ?? '').replace(/^BAYSE /, ''), price: formatPence(o.amount_pence, o.currency) })}</p>
                  <p className="text-muted">{t('Your exclusive BAYSE studio member price.')}</p>
                </div>
              ))}
              <Link href="/join" className={`${buttonClass('primary')} mt-1`}>{t('See my member upgrades')}</Link>
            </div>
          )}
        </Card>
      )}
      {!studioMember && ended?.ended_at && (
        <Notice tone="warning" title={t('Your studio membership has ended')}>
          {t('Your included BAYSE Foundation access stays on until {date}.', { date: fmtDate(addDays(ended.ended_at, NOTICE_DAYS)) })}
          {onStudioPrice && s?.current_period_end ? <> {t('Your studio member price ends with your paid period on {date}. Nothing more will be taken at that price, and your payment is never raised without your agreement.', { date: fmtDate(s.current_period_end) })}</> : null}
          {' '}To carry on after that, choose a standard-price membership.
        </Notice>
      )}
      <Card>
        <p className="eyebrow">{t('Digital membership')}</p>
        {s ? (
          <div className="mt-2 space-y-1">
            <p className="font-medium" data-plan>{bill?.plans?.name ?? s.plans?.name ?? t('BAYSE membership')}{bill?.prices && (bill.prices.billing_interval === 'year' || bill.prices.billing_interval === '28_days') ? ` · ${t(INTERVAL_LABEL[bill.prices.billing_interval])}` : ''} · {STATUS[s.status] ? t(STATUS[s.status]) : s.status}</p>
            {legacy && <p className="text-sm text-muted" data-legacy>{t('This membership is no longer sold. Yours carries on exactly as you bought it, and you can manage it here as usual.')}</p>}
            {s.trial_end && s.status === 'trialing' && <p className="text-sm text-muted">{t('Free trial until {date}. Your first payment is taken then. You can cancel before then and you will not be charged.', { date: fmtDate(s.trial_end) })}</p>}
            {next && !cancelRequested && (
              <p className="text-sm" data-next-payment>
                {rich(next.at ? t('Next payment: <b>{price}</b> on <b>{date}</b>', { price: next.amountPence != null ? pay(next.amountPence) : t('your membership price'), date: fmtDate(next.at) }) : t('Next payment: <b>{price}</b>', { price: next.amountPence != null ? pay(next.amountPence) : t('your membership price') }), '')}
                {bill?.prices ? <span className="text-muted"> · {t(billedText(bill.prices.billing_interval))}</span> : null}
              </p>
            )}
            {ending && <p className="text-sm" data-ending>{rich(s.status === 'trialing' ? t('Cancelled. Your trial ends on <b>{date}</b> and you will not be charged.', { date: fmtDate(ending) }) : t('Cancelled. Your membership ends on <b>{date}</b>.', { date: fmtDate(ending) }), '')}</p>}
            {!ending && cancelRequested && <p className="text-sm" data-ending>{t('Your cancellation has been received and is being confirmed. You do not need to do anything else.')}</p>}
            <div className="flex flex-wrap gap-2 pt-3">
              <form action={openBillingPortal}><FormButton className={buttonClass('secondary')}>{t('Billing and card')}</FormButton></form>
              {switchTo && !ending && !cancelRequested && (
                // Changing how you pay goes through the same place every other membership change does.
                <form action={openBillingPortal}><input type="hidden" name="flow" value="switch" />
                  <FormButton className={buttonClass('secondary')} data-switch-interval={switchTo.interval}>{switchTo.interval === 'year' ? t('Switch to annual · {price} a year', { price: pay(switchTo.amount_pence) }) : t('Switch to every 28 days · {price}', { price: pay(switchTo.amount_pence) })}</FormButton>
                </form>
              )}
              {!ending && !cancelRequested && <Link href="/you/membership/cancel" className={buttonClass('quiet')} data-cancel-link>{t('Cancel membership')}</Link>}
            </div>
          </div>
        ) : (
          <div className="mt-2">
            {returning ? (
              <><p className="font-medium">{t('Your membership has ended')}</p><p className="mt-1 text-sm text-muted">{t('Choose a membership to carry on. Your plan and progress are saved.')}</p></>
            ) : (
              <><p className="font-medium">{t('Start your 7-day free trial')}</p><p className="mt-1 text-sm text-muted">{t('Choose Foundation or Inner Circle, paid annually or every 28 days, and add your card. Nothing is taken for 7 days, and you can cancel any time before then.')}</p></>
            )}
            <Link href="/join" className={`${buttonClass('primary')} mt-3`}>{returning ? t('Choose a membership') : t('Start free trial')}</Link>
          </div>
        )}
      </Card>
      {!studioMember && (
        <Card>
          <p className="eyebrow">{t('Already a BAYSE studio member?')}</p>
          {pending ? (
            <>
              <p className="mt-2 text-sm text-muted">{t('Your request to link {studio} is waiting for the studio to confirm it. Have a studio member code? Enter it to switch everything on now.', { studio: pending.studios?.name ?? t('your studio') })}</p>
              <form action={redeemStudioCode} className="mt-3 flex flex-wrap items-end gap-2">
                <label className="block min-w-0 flex-1 text-sm">{t('Your studio member code')}
                  <input name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" placeholder={t('e.g. BOLT-AB12CD34')} className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm uppercase" />
                </label>
                <FormButton className={buttonClass('primary')}>{t('Use code')}</FormButton>
              </form>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">{t('Active £99 and £148 studio memberships include BAYSE Foundation free and half price on Inner Circle.')}</p>
              <form action={redeemStudioCode} className="mt-3 flex flex-wrap items-end gap-2" data-studio-code>
                <label className="block min-w-0 flex-1 text-sm">{t('Your studio member code')}
                  <input name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" placeholder={t('e.g. BOLT-AB12CD34')} className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm uppercase" />
                </label>
                <FormButton className={buttonClass('primary')}>{t('Use code')}</FormButton>
              </form>
              <p className="mt-4 text-sm text-muted">{t('No code? Ask at your studio, or tell us your studio below and your studio team will confirm it.')}</p>
              <form action={requestStudioLink} className="mt-3 space-y-2">
                <label className="block text-sm">{t('Your studio')}
                  <select name="studio_id" required className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm">
                    <option value="">{t('Choose a studio')}</option>
                    {(studios ?? []).map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm">{t('Your studio membership')}
                  <select name="tier" required className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm">
                    <option value="studio_99">{t('£99 membership')}</option>
                    <option value="studio_148">{t('£148 membership')}</option>
                    <option value="other">{t('Another membership or class pack')}</option>
                  </select>
                </label>
                <label className="block text-sm">{t('Name or email your studio knows you by (optional)')}
                  <input name="member_ref" maxLength={80} className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm" />
                </label>
                <FormButton className={buttonClass('secondary')}>{t('Ask my studio to confirm')}</FormButton>
              </form>
            </>
          )}
        </Card>
      )}
      {shareLink && (
        <Card id="refer">
          <p className="eyebrow">{t('Refer a friend')}</p>
          <h2 className="mt-1 text-lg font-semibold">{t('Give 7 days free. Get a free week.')}</h2>
          <p className="mt-2 text-sm text-muted">{t('Share your link. When a friend starts a membership with it, your next payment moves back a week. One free week for every friend who joins, with no limit.')}</p>
          <div className="mt-3"><ReferFriend link={shareLink} /></div>
          {friends.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-stone pt-4 text-sm" data-referrals>
              <p className="font-medium">{friends.length === 1 ? t('1 friend has joined') : t('{n} friends have joined', { n: friends.length })} · {weeksAdded === 1 ? t('1 free week added') : t('{n} free weeks added', { n: weeksAdded })}</p>
              <ul className="space-y-1 text-muted">
                {friends.map((f, i) => (
                  <li key={i}>{t('{name} joined {date}', { name: f.friend_name, date: fmtDate(f.joined_at) })} · {f.reward_status === 'applied' ? (f.reward_to ? t('free week added, payment moved to {date}', { date: fmtDate(f.reward_to) }) : t('free week added')) : t('free week on its way')}</li>
                ))}
              </ul>
              {weeksWaiting > 0 && <p className="text-muted">{ending ? t('A free week moves your next payment, so it cannot be added while your membership is cancelled.') : s?.status === 'past_due' ? t('Your free week will be added as soon as your overdue payment has gone through.') : t('A free week is still being added. It will show here shortly.')}</p>}
            </div>
          )}
        </Card>
      )}
      <Card>
        <p className="eyebrow">{t('Have a BAYSE code?')}</p>
        <p className="mt-2 text-sm text-muted">{t('Choose a membership, then tap “Add promotion code” on the payment step.')}</p>
      </Card>
      <Card>
        <p className="eyebrow">{t('What you can use')}</p>
        {m.entitlements.size ? (
          <ul className="mt-2 grid grid-cols-2 gap-1 text-sm">{[...m.entitlements].sort().map((k) => <li key={k}>· {k.replace(/_/g, ' ')}</li>)}</ul>
        ) : <p className="mt-2 text-sm text-muted">{t('Nothing switched on yet.')}</p>}
      </Card>
    </main>
  );
}
