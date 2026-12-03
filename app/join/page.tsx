import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { requireUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';
import { loadBilling } from '@/lib/billing/trial';
import { firstPaymentAt, trialDaysFor } from '@/lib/billing/trial-math';
import { isUuid } from '@/lib/billing/stripe-map';
import { stripePublishableKey } from '@/lib/env';
import { TIERS } from '@/lib/site/offer';
import { Card, Notice, buttonClass } from '@/components/ui';
import { EmbeddedCheckout } from '@/components/billing/EmbeddedCheckout';
import { formatPence, type Plan, type Price } from '@/lib/types';
import { TEST_MODE_FLAG, TEST_MODE_DAYS } from '@/lib/billing/test-mode';
import { enterTestMode } from './actions';
import { redeemStudioCode } from '@/app/(member)/you/membership/actions';
import { pricesFor, INCLUDED_PLAN_KEY } from '@/lib/billing/studio-pricing';
import { createAdminClient } from '@/lib/supabase/admin';
import { ANNUAL_OFFER, ANNUAL_SAVING_NOTE, INTERVAL_LABEL, PLAN_COOKIE, RETIRED_PLAN_KEYS, annualSaving, isSellablePlan, monthlyEquivalent, parseInterval, parsePlanChoice, perText, planCta } from '@/lib/billing/offer-math';
import { DROP_IN_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { getI18n } from '@/lib/i18n/server';

export const metadata = { title: 'Choose your membership' };
export const dynamic = 'force-dynamic';

// Joining BAYSE, inside the app. Two steps on one screen: pick a membership and how to pay for it (annually
// or every 28 days), then add payment details with Apple Pay, Google Pay or a card. A first membership starts
// with a 7-day free trial: the card is saved, nothing is taken, and the membership begins when the trial ends.
// The plan and billing interval chosen on the pricing page arrive here (in the link, or remembered in a cookie
// through sign-up) and open the payment step for that exact price. The price is always looked up again here
// from the prices this member may buy; checkout checks it once more on the server.

const day = (ms: number) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(new Date(ms));
const per = (p: Price) => perText(p.billing_interval);
const intervalName = (i: string) => (i === 'year' || i === '28_days' ? INTERVAL_LABEL[i] : 'Monthly');

const CODE_MSG: Record<string, string> = {
  invalid: 'That code was not recognised. Check it and try again: codes look like BOLT-AB12CD34.',
  used: 'That code has already been used. Ask your studio team for a new one.',
  expired: 'That code has expired. Ask your studio team for a new one.',
  already: 'Your studio membership is already linked to this account.',
  slow_down: 'Too many tries. Please wait an hour and try again, or ask your studio team.',
  failed: 'We could not check that code just now. Please try again.',
};

export default async function Join({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  // An old BAYSE Black link (its plan name, or its price id) goes to the current membership page, signed in or not.
  if ((RETIRED_PLAN_KEYS as readonly string[]).includes(sp.plan ?? '')) redirect('/pricing?from=black#prices');
  if (isUuid(sp.price)) {
    let retired = false;
    try {
      const { data: old } = await createAdminClient().from('prices').select('plans(key, sellable)').eq('id', sp.price).maybeSingle();
      const oldPlan = old?.plans as unknown as { key: string; sellable: boolean | null } | null;
      retired = Boolean(oldPlan) && !isSellablePlan(oldPlan?.key, oldPlan?.sellable);
    } catch (e) {
      console.error('[join] could not look up a price from a link:', e instanceof Error ? e.message : e);
    }
    if (retired) redirect('/pricing?from=black#prices');
  }
  const user = await requireUser(sp.price && isUuid(sp.price) ? `/join?price=${sp.price}` : '/join');
  if (!hasAccount(user)) redirect('/start/account');

  const supabase = await createClient();
  const [billing, { data: planRows }, { data: priceRows }, { data: testFlag }, { data: eligibleRaw }, { data: singleOnSale }] = await Promise.all([
    loadBilling(supabase, user.id),
    supabase.from('plans').select('id, key, name, description, sort, is_hypothesis, sellable').eq('active', true).order('sort'),
    supabase.from('prices').select('id, plan_id, stripe_price_id, billing_interval, amount_pence, currency, trial_days, audience').eq('active', true).order('amount_pence'),
    supabase.from('feature_flags').select('enabled').eq('key', TEST_MODE_FLAG).maybeSingle(),
    // Decided by the database: a verified, in-date £99 or £148 studio link. Checkout asks again on the server.
    supabase.rpc('studio_price_eligible'),
    supabase.rpc('single_class_on_sale'),
  ]);
  if (billing.subscribed) redirect('/you/membership?already=1');

  // Only memberships that are on sale are offered. BAYSE Black is no longer sold.
  const plans = ((planRows ?? []) as (Plan & { sellable?: boolean | null })[]).filter((p) => isSellablePlan(p.key, p.sellable));
  const studioMember = eligibleRaw === true;
  // Pounds on the English site, euros in the other languages. Studio member prices are pounds only, so a
  // studio member is always shown pounds. Only prices in that one currency are offered, so a member can
  // never be shown or sold the same membership twice.
  const { locale } = await getI18n();
  const currency = studioMember ? 'gbp' : currencyForLocale(locale);
  const fmt = (minor: number) => money(minor, currency, locale);
  const planIds = new Set(plans.map((p) => p.id));
  const allPrices = ((priceRows ?? []) as Price[]).filter((p) => planIds.has(p.plan_id) && (p.currency ?? 'gbp').toLowerCase() === currency);
  const includedPlanId = plans.find((p) => p.key === INCLUDED_PLAN_KEY)?.id ?? null;
  // Studio members see their member prices (every 28 days) and are never offered Foundation to buy (it is
  // included). The annual prices are standard prices, so they are not offered to them.
  const prices = pricesFor(allPrices, studioMember).filter((p) => !(studioMember && p.plan_id === includedPlanId));
  const standardFor = (planId: string, interval: string) => allPrices.find((p) => p.plan_id === planId && p.audience !== 'studio' && p.billing_interval === interval) ?? null;

  // Billing intervals this member can choose between: every 28 days first (selected to begin with), then annual.
  const intervals = ['28_days', 'year', 'month'].filter((i) => prices.some((p) => p.billing_interval === i));
  // The membership picked on the pricing page: in the link, or remembered through sign-up.
  const remembered = sp.all ? null : parsePlanChoice((await cookies()).get(PLAN_COOKIE)?.value);
  const picked = parsePlanChoice(sp.plan, sp.billing) ?? remembered;
  const askedInterval = parseInterval(sp.billing) ?? picked?.interval ?? null;
  const interval = askedInterval && intervals.includes(askedInterval) ? askedInterval : intervals[0] ?? '28_days';
  const priceFor = (planId: string) => prices.find((p) => p.plan_id === planId && p.billing_interval === interval) ?? prices.find((p) => p.plan_id === planId) ?? null;
  const pickedPlan = picked ? plans.find((p) => p.key === picked.plan) ?? null : null;
  // Only a price that can actually be bought opens the payment step by itself; otherwise the list shows.
  const pickedPrice = pickedPlan && !sp.all ? prices.find((p) => p.plan_id === pickedPlan.id && p.billing_interval === picked!.interval && p.stripe_price_id) ?? null : null;
  const publishableKey = stripePublishableKey();
  const ready = Boolean(publishableKey);
  const chosen = isUuid(sp.price) ? prices.find((p) => p.id === sp.price) ?? null : pickedPrice;
  const chosenPlan = chosen ? plans.find((p) => p.id === chosen.plan_id) ?? null : null;
  const freeTrial = !billing.hadMembership;
  const chosenTrialDays = chosen ? trialDaysFor(billing.hadMembership, chosen.trial_days) : 0;
  const firstPayment = firstPaymentAt(chosenTrialDays);

  return (
    <div className="warm min-h-dvh">
      <main className="page space-y-5" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
        <Link href={chosen ? `/join?all=1&billing=${chosen.billing_interval}` : '/today'} className="text-sm text-muted hover:text-ink">← {chosen ? 'All memberships' : freeTrial ? 'Not now' : 'Back'}</Link>

        {chosen && chosenPlan ? (
          <>
            <h1 className="text-xl font-semibold">{firstPayment ? `Start your ${chosenTrialDays}-day free trial` : `Join ${chosenPlan.name.replace(/^BAYSE /, '')}`}</h1>
            <Card>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">{chosenPlan.name}</p>
                <p className="text-sm" data-chosen-price><span className="font-serif text-xl">{fmt(chosen.amount_pence)}</span> <span className="text-muted">{per(chosen)}</span></p>
              </div>
              <p className="mt-2 text-sm font-medium" data-chosen-terms>{planCta(chosenPlan.name, chosen.amount_pence, chosen.billing_interval, chosenTrialDays, fmt).line}</p>
              {chosen.billing_interval === 'year' && <p className="mt-1 text-sm text-muted">An annual membership is paid in one charge of {fmt(chosen.amount_pence)} and renews each year. That is {fmt(monthlyEquivalent(chosen.amount_pence))} a calendar month.</p>}
              <p className="mt-2 text-sm text-muted">
                {firstPayment
                  ? <><strong className="text-ink">Nothing to pay today.</strong> Add your card to start your free trial. Your first payment of <strong className="text-ink">{fmt(chosen.amount_pence)}</strong> is taken on <strong className="text-ink">{day(firstPayment)}</strong>, and not at all if you cancel before then.</>
                  : <><strong className="text-ink">{fmt(chosen.amount_pence)} is due today</strong> and your membership starts straight away. It then renews {per(chosen)}.</>}
                {chosen.audience === 'studio' && <> This is your BAYSE studio member price, half the standard price, for as long as your studio membership is active.</>}
                {' '}Manage or cancel from You → Membership.
              </p>
            </Card>
            {ready && chosen.stripe_price_id ? (
              <>
                <EmbeddedCheckout priceId={chosen.id} publishableKey={publishableKey} />
                <p className="text-xs text-muted">Pay with Apple Pay, Google Pay or a card. Payments are handled securely by Stripe; BAYSE never sees your card number.{chosen.audience === 'studio' ? '' : <> Have a BAYSE code? Tap <strong>Add promotion code</strong> in the form.</>}</p>
              </>
            ) : (
              <Notice tone="warning" title="Payments are being switched on">This membership cannot be bought just yet. Please check back shortly.</Notice>
            )}
          </>
        ) : (
          <>
            <div>
              <h1 className="text-xl font-semibold">{studioMember ? 'Your studio member upgrades' : freeTrial ? 'Start your 7-day free trial' : 'Choose your membership'}</h1>
              <p className="mt-2 text-muted">
                {studioMember
                  ? <>BAYSE Foundation is included with your studio membership. Add on-demand classes, live classes, your personal plan, nutrition and progress with Inner Circle, at half the standard price.</>
                  : freeTrial
                  ? <>Choose your membership and how you would like to pay, then add your card. <strong className="text-ink">Nothing is taken for 7 days</strong>, and you can cancel any time before then in a couple of taps.</>
                  : <>Choose a membership to carry on where you left off. Your plan and progress are saved.</>}
              </p>
            </div>
            {sp.welcome && <Notice tone="success" title="Account created">Your plan is saved. One last step to start your free trial.</Notice>}
            {sp.checkout === 'open' && <Notice title="Payment not finished">Nothing was charged. Choose a membership to try again.</Notice>}
            {sp.code === 'ok' && <Notice tone="success" title="Code accepted">Your studio membership is linked. BAYSE Foundation is free, and Inner Circle is at your studio member price below.</Notice>}
            {sp.code && sp.code !== 'ok' && <Notice tone="error">{CODE_MSG[sp.code] ?? CODE_MSG.failed}</Notice>}
            {!studioMember && (
              // Asked before anyone pays: studio members enter the code their studio gave them and see their prices.
              <Card data-studio-question>
                <h2 className="text-lg font-semibold">Are you a BAYSE studio member?</h2>
                <p className="mt-1 text-sm text-muted">On a £99 or £148 membership at one of our reformer studios? BAYSE Foundation (usually £19.99) is <strong className="text-ink">free for you</strong>, and Inner Circle is half price. Enter your studio code and your prices change straight away.</p>
                <details className="group mt-3" open={Boolean(sp.code && sp.code !== 'ok')}>
                  <summary className={`${buttonClass('secondary', true)} cursor-pointer list-none group-open:hidden`}>Yes, I have a studio code</summary>
                  <form action={redeemStudioCode} className="mt-1 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="back" value="join" />
                    <label className="block min-w-0 flex-1 text-sm">Your studio member code
                      <input name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" placeholder="e.g. BOLT-AB12CD34" className="mt-1 block min-h-tap w-full rounded-2xl border border-stone bg-surface px-3 text-sm uppercase" />
                    </label>
                    <button className={buttonClass('primary')}>Use code</button>
                  </form>
                  <p className="mt-2 text-xs text-muted">No code yet? Ask at your studio. You can also add it later under You → Membership.</p>
                </details>
                <p className="mt-3 text-xs text-muted">Not a studio member? Choose your membership below.</p>
              </Card>
            )}
            {studioMember && (
              <Card>
                <p className="eyebrow">Included with your studio membership</p>
                <h2 className="mt-1 text-lg font-semibold">BAYSE Foundation · Free</h2>
                <p className="mt-1 text-sm text-muted">The workout builder and the community. Nothing to pay and nothing to set up.</p>
              </Card>
            )}
            {intervals.length > 1 && (
              // Both ways to pay are always visible. Every 28 days is selected to begin with.
              <div data-billing-toggle>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="How would you like to pay?">
                  {intervals.map((i) => (
                    <Link key={i} href={`/join?all=1&billing=${i}`} aria-current={i === interval ? 'true' : undefined} data-billing={i}
                      className={`flex min-h-[56px] flex-col items-center justify-center rounded-2xl border px-3 py-2 text-center ${i === interval ? 'border-ink bg-ink text-bg' : 'border-stone hover:border-ink'}`}>
                      <span className="text-sm font-bold uppercase">{intervalName(i)}</span>
                      <span className="text-[11px] opacity-80">{i === 'year' ? ANNUAL_OFFER : i === '28_days' ? '13 payments a year' : ''}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {plans.map((plan) => {
              const p = priceFor(plan.id);
              if (!p) return null;
              const annual = p.billing_interval === 'year';
              const was = studioMember ? standardFor(plan.id, p.billing_interval) : null;
              const every28 = annual ? standardFor(plan.id, '28_days') : null;
              const tier = TIERS.find((t) => t.key === plan.key);
              const featured = plan.key === 'club';
              const trialDays = trialDaysFor(billing.hadMembership, p.trial_days);
              const cta = planCta(plan.name, p.amount_pence, p.billing_interval, trialDays, fmt);
              const highlight = studioMember ? tier?.studioHighlight : annual && every28 ? `Save ${fmt(annualSaving(every28.amount_pence, p.amount_pence))} a year` : tier?.highlight ? `The full BAYSE Club for ${fmt(Math.round(p.amount_pence / 28))} a day` : '';
              return (
                <Card key={plan.id} className={featured ? 'border-ink' : undefined} data-plan-card={plan.key} data-interval={p.billing_interval}>
                  {featured && <p className="eyebrow mb-2">{annual ? 'Most popular · best value' : 'Most popular'}</p>}
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold">{plan.name}</h2>
                    <p className="text-sm"><span className="font-serif text-xl">{fmt(p.amount_pence)}</span> <span className="text-muted">{per(p)}</span></p>
                  </div>
                  {annual && <p className="mt-1 text-sm text-muted">Works out at {fmt(monthlyEquivalent(p.amount_pence))} a calendar month. The full {fmt(p.amount_pence)} is billed once a year.</p>}
                  {was && <p className="mt-1 text-sm"><strong>50% studio member discount.</strong> <span className="text-muted">Standard price <span className="line-through">{formatPence(was.amount_pence, was.currency)}</span>.</span></p>}
                  <p className="mt-1 text-sm text-muted">{tier?.bestFor ?? plan.description}</p>
                  {highlight && <p className="mt-3 border border-stone px-3 py-2 text-sm font-bold">{highlight}</p>}
                  {tier && <ul className="mt-3 space-y-1 text-sm">{(tier.items as readonly string[]).map((i) => <li key={i}>· {i}</li>)}</ul>}
                  <div className="mt-4 space-y-2">
                    {p.stripe_price_id && ready ? (
                      <Link href={`/join?price=${p.id}`} className={buttonClass(featured ? 'solid' : 'primary', true)} data-plan-cta>{cta.button}</Link>
                    ) : (
                      <span aria-disabled className={`${buttonClass('secondary', true)} cursor-not-allowed opacity-50`}>Available soon</span>
                    )}
                    {/* The full price and how often it is taken, beside the button. */}
                    <p className="text-center text-sm" data-plan-terms>{cta.line}</p>
                  </div>
                </Card>
              );
            })}
            {intervals.includes('year') && interval === 'year' && <p className="text-xs text-muted">{ANNUAL_SAVING_NOTE}</p>}
            {!studioMember && singleOnSale === true && <p className="text-center text-sm"><Link href="/live" className="font-medium underline" data-single-class-link>Book a single live class · {fmt(DROP_IN_MINOR[currency])}</Link></p>}
            <p className="text-xs text-muted">Pay in the app with Apple Pay, Google Pay or a card. {studioMember ? 'Your member price applies while your studio membership is active. If it ends we tell you at least 28 days ahead and never raise your payment without your agreement.' : <>Have a BAYSE code? Choose a membership, then tap <strong>Add promotion code</strong> on the payment step. </>} Manage or cancel from your account.</p>
            {testFlag?.enabled === true && (
              // TEMPORARY: skip payment while the platform is being tested. Switch off the test_mode flag in Admin → Feature flags.
              <form action={enterTestMode} className="space-y-2 border-t border-stone pt-5">
                {sp.test === 'failed' && <Notice tone="warning" title="Test mode did not start">Access could not be given. Please try again.</Notice>}
                <button type="submit" className={buttonClass('secondary', true)}>Test mode · skip payment</button>
                <p className="text-xs text-muted">For testing only. Opens everything for {TEST_MODE_DAYS} days with no card and no payment.</p>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
