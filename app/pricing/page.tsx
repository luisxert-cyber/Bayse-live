import Link from 'next/link';
import { PricingChooser } from '@/components/site/PricingChooser';
import { StudioFinder } from '@/components/site/StudioFinder';
import { ReviewsBadge } from '@/components/site/ReviewsBadge';
import { SitePage } from '@/components/site/SitePage';
import { PageHero, Check } from '@/components/site/PageHero';
import { wrap, PHOTO, CodesSection, TrialCta } from '@/components/site/sections';
import { TIERS, PRIVATE_SESSION_PRICE, LIVE_CLASSES_PLANNED, STRAPLINE } from '@/lib/site/offer';
import { annualSaving, monthlyEquivalent, yearAt28DayRate } from '@/lib/billing/offer-math';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { getUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';
import { pricingJsonLd, jsonLd } from '@/lib/site/seo';
import { getI18n } from '@/lib/i18n/server';
import { localise, tx } from '@/lib/i18n/translate';

// Every amount on this page, in the visitor's currency: pounds on the English site, euros in the other languages.
// In pounds these are exactly the figures the page has always shown.
async function prices() {
  const { locale } = await getI18n();
  const currency = currencyForLocale(locale), P = STANDARD_MINOR[currency];
  const fmt = (minor: number) => money(minor, currency, locale);
  const plan = (key: 'essential' | 'club') => ({
    every28: fmt(P[key]['28_days']), year: fmt(P[key].year), yearAt28: fmt(yearAt28DayRate(P[key]['28_days'])),
    saving: fmt(annualSaving(P[key]['28_days'], P[key].year)), monthly: fmt(monthlyEquivalent(P[key].year)),
  });
  return { foundation: plan('essential'), inner: plan('club'), single: fmt(DROP_IN_MINOR[currency]) };
}

export async function generateMetadata() {
  const { t } = await getI18n();
  const { foundation, inner, single } = await prices();
  return {
    title: t('Pricing'),
    description: t('The BAYSE Club online membership: Foundation {f28} and Inner Circle {ic28} every 28 days, or {fYear} and {icYear} a year, after 7 days free. A single live class is {single}. BAYSE studio members get Foundation included and half price on Inner Circle.',
      { f28: foundation.every28, ic28: inner.every28, fYear: foundation.year, icYear: inner.year, single }),
  };
}
// Signed-in visitors are shown the right wording for them (no second free trial is promised), so the page reads the session.
export const dynamic = 'force-dynamic';

const ROWS: [string, boolean, boolean][] = [
  [tx('The workout builder'), true, true],
  [tx('The BAYSE Club community, General Chat, Circles and your studio’s group'), true, true],
  [tx('Member-led walking, padel and social groups, and members near you'), true, true],
  [tx('On-demand Pilates classes'), false, true],
  [tx('Reformer at home classes'), false, true],
  [tx('Unlimited live classes (up to {live} a week)'), false, true],
  [tx('Your personal plan, 4 to 12 weeks'), false, true],
  [tx('Six programmes for your stage of life'), false, true],
  [tx('Nutrition: recipes with videos, a weekly food plan, food diary and shopping lists'), false, true],
  [tx('Daily recovery, sleep and effort scores'), false, true],
  [tx('Levels, the weekly league, challenges and member rewards'), false, true],
];

// The same rows, grouped by the first plan that includes them (for phones).
const COMPARE_GROUPS = [
  { title: tx('Both memberships'), note: tx('Foundation and Inner Circle'), rows: ROWS.filter(([, f]) => f).map(([label]) => label) },
  { title: tx('Inner Circle'), note: tx('Everything above, plus'), rows: ROWS.filter(([, f, ic]) => !f && ic).map(([label]) => label) },
];

// The question about booking one class only shows once single classes are on sale.
const SINGLE_CLASS_QUESTION = tx('Can I book one live class without a membership?');

const FAQ: [string, string][] = [
  [tx('Every 28 days or annual: what is the difference?'), tx('Every 28 days is 13 payments in 52 weeks ({fYearAt28} for Foundation, {icYearAt28} for Inner Circle). Annual is a yearly membership paid in one charge: {fYear} for Foundation and {icYear} for Inner Circle, which saves {fSaving} and {icSaving}. That is {fMonthly} and {icMonthly} a calendar month, with the full price billed yearly. You get the same membership either way.')],
  [tx('What happens after my free trial?'), tx('On day 8 your chosen membership starts and the first payment is taken: the first 28 days, or the full year if you chose annual. Cancel at any point in the first 7 days from My BAYSE and you pay nothing. The free trial is once per account.')],
  [tx('How do I cancel?'), tx('From My BAYSE → Membership, at any time. A membership paid every 28 days needs 28 days’ notice; if your next payment falls inside that notice you pay one last period and keep everything until it ends. An annual membership runs to the end of the year you have paid for and does not renew. The terms explain this with an example.')],
  [tx('Can I change membership or how I pay?'), tx('Yes. From My BAYSE → Membership you can move between Foundation and Inner Circle, or switch between paying every 28 days and annually.')],
  [SINGLE_CLASS_QUESTION, tx('Yes. Choose a class on the timetable and pay {single} when you book. It buys one place in that class. If you have never had a membership you can still start your 7-day free trial afterwards.')],
  [tx('I’m a BAYSE studio member. Do I pay?'), tx('Active £99 and £148 studio memberships include BAYSE Foundation at no extra cost. Inner Circle is £19.99 every 28 days, half the standard price. Enter the studio code your studio gives you in the app and your member price applies straight away.')],
  [tx('What if my studio membership ends?'), tx('We tell you at least 28 days ahead. Included Foundation access then ends, and a half-price Inner Circle membership is set to finish at the end of a paid period unless you choose a standard-price membership. We never raise what you pay without you agreeing to it.')],
  [tx('Do you offer private 1-to-1 sessions?'), tx('Private video sessions are booked on their own, at {privatePrice} for 40 minutes. They are not part of a membership.')],
];

export default async function Pricing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, l } = await getI18n();
  const { foundation, inner, single } = await prices();
  // The amounts and numbers that go into the wording above, in {curly brackets}.
  const WORDS = {
    live: LIVE_CLASSES_PLANNED, single, privatePrice: PRIVATE_SESSION_PRICE,
    fYearAt28: foundation.yearAt28, icYearAt28: inner.yearAt28, fYear: foundation.year, icYear: inner.year,
    fSaving: foundation.saving, icSaving: inner.saving, fMonthly: foundation.monthly, icMonthly: inner.monthly,
  };
  const sp = await searchParams;
  // Someone signed in who has had a membership before is not promised a second free trial.
  let trialEligible = true, signedIn = false, singleClass = false;
  try {
    const supabase = await createClient();
    // The single-class link shows once those sales are switched on (Admin → Feature flags).
    singleClass = (await supabase.rpc('single_class_on_sale')).data === true;
    const user = await getUser();
    if (user && hasAccount(user)) {
      signedIn = true;
      const { count } = await supabase.from('subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
      trialEligible = (count ?? 0) === 0;
    }
  } catch { /* signed-out wording */ }
  // The lists above are written in English; this is where they are put into the visitor's language.
  const rows = localise(ROWS, t, WORDS);
  const compareGroups = localise(COMPARE_GROUPS, t, WORDS);
  const faq = localise(FAQ.filter(([q]) => singleClass || q !== SINGLE_CLASS_QUESTION), t, WORDS);
  return (
    <SitePage>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(pricingJsonLd)} />
      <PageHero eyebrow={t('Pricing')} title={t('7 days free. Then from {price}.', { price: foundation.every28 })} intro={`${t(STRAPLINE)} ${t('Two memberships, paid every 28 days or once a year. New to BAYSE? Try either free for 7 days.')}`} image={PHOTO.core} cta={false} />

      {sp.from === 'black' && (
        // An old BAYSE Black link lands here.
        <p className={`${wrap} pt-8 text-sm`} role="status" data-black-retired><strong>{t('BAYSE Black is no longer available to join.')}</strong> <span className="text-muted">{t('Foundation and Inner Circle are our two online memberships. Private 1-to-1 sessions are booked on their own.')}</span></p>
      )}
      <PricingChooser trialEligible={trialEligible} signedIn={signedIn} singleClass={singleClass} />
      <ReviewsBadge />

      <section className={`${wrap} pb-12`}>
        <h2 className="text-[30px] sm:text-[40px]">{t('Compare memberships')}</h2>
        {/* Phones: the same comparison as two short lists, so nothing runs off the screen */}
        <div className="mt-5 space-y-4 md:hidden" data-compare-mobile>
          {compareGroups.map((g) => (
            <div key={g.title} className="border border-stone p-5">
              <p className="text-lg font-bold uppercase">{g.title}</p>
              <p className="text-xs text-muted">{g.note}</p>
              <ul className="mt-3 space-y-2 text-[15px]">{g.rows.map((label) => <li key={label} className="flex gap-3"><span className="shrink-0"><Check /></span><span>{label}</span></li>)}</ul>
            </div>
          ))}
        </div>
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[520px] border border-stone text-sm">
            <thead>
              <tr className="border-b border-stone text-left"><th className="p-3 font-normal text-muted">{t('What you get')}</th>{TIERS.map((tier) => { const p = tier.key === 'club' ? inner : foundation; return <th key={tier.key} className="p-3 text-center font-bold uppercase">{tier.name.replace('BAYSE ', '')}<br /><span className="text-xs font-normal normal-case text-muted">{t('{price} every 28 days · {annual} a year', { price: p.every28, annual: p.year })}</span></th>; })}</tr>
            </thead>
            <tbody>
              {rows.map(([label, ...cols]) => (
                <tr key={label} className="border-t border-stone"><td className="p-3">{label}</td>{cols.map((on, i) => <td key={i} className="p-3 text-center"><Check on={on} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${wrap} grid gap-4 pb-12 md:grid-cols-2`}>
        <div className="border border-stone p-6">
          <p className="eyebrow">{t('Community')}</p>
          <h3 className="mt-2 text-2xl font-bold uppercase">{t('Both memberships include the community')}</h3>
          <p className="mt-3 text-muted">{t('The BAYSE Club feed, a group for each BAYSE studio, and walking, padel and social groups that members set up and run themselves. It’s part of both memberships, not an extra.')}</p>
          <Link href={l('/the-community')} className="mt-5 inline-flex min-h-[44px] items-center border border-white px-5 text-sm font-bold uppercase hover:bg-white hover:text-black">{t('See the community')}</Link>
        </div>
        <div className="border border-stone p-6">
          <p className="eyebrow">{t('1-to-1s')}</p>
          <h3 className="mt-2 text-2xl font-bold uppercase">{t('Private video sessions')}</h3>
          <p className="mt-3 text-muted">{t('40 minutes with a BAYSE instructor, just you. {privatePrice} each, booked on their own. Free to cancel up to 12 hours before.', WORDS)}</p>
          <Link href={l('/instructors')} className="mt-5 inline-flex min-h-[44px] items-center border border-white px-5 text-sm font-bold uppercase hover:bg-white hover:text-black">{t('Meet the instructors')}</Link>
        </div>
      </section>

      <CodesSection />

      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h2 className="text-[30px] sm:text-[40px]">{t('Pricing questions')}</h2>
        <div className="mt-6 divide-y divide-stone border-y border-stone">
          {faq.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<span aria-hidden className="text-muted transition-transform group-open:rotate-45">+</span></summary>
              <p className="mt-2 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <StudioFinder />
      <TrialCta />
    </SitePage>
  );
}
