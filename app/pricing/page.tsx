import Link from 'next/link';
import { PricingChooser } from '@/components/site/PricingChooser';
import { StudioFinder } from '@/components/site/StudioFinder';
import { ReviewsBadge } from '@/components/site/ReviewsBadge';
import { SitePage } from '@/components/site/SitePage';
import { PageHero, Check } from '@/components/site/PageHero';
import { wrap, PHOTO, CodesSection, TrialCta } from '@/components/site/sections';
import { TIERS, BILLING, PRIVATE_SESSION_PRICE, LIVE_CLASSES_PLANNED, STRAPLINE, SINGLE_CLASS_PRICE } from '@/lib/site/offer';
import { getUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { createClient } from '@/lib/supabase/server';
import { pricingJsonLd, jsonLd } from '@/lib/site/seo';

export const metadata = { title: 'Pricing', description: `The BAYSE Club online membership: Foundation ${TIERS[0].price} and Inner Circle ${TIERS[1].price} every 28 days, or ${TIERS[0].annual} and ${TIERS[1].annual} a year, after 7 days free. A single live class is ${SINGLE_CLASS_PRICE}. BAYSE studio members get Foundation included and half price on Inner Circle.` };
// Signed-in visitors are shown the right wording for them (no second free trial is promised), so the page reads the session.
export const dynamic = 'force-dynamic';

const ROWS: [string, boolean, boolean][] = [
  ['The workout builder', true, true],
  ['The BAYSE Club community, General Chat, Circles and your studio’s group', true, true],
  ['Member-led walking, padel and social groups, and members near you', true, true],
  ['On-demand Pilates classes', false, true],
  ['Reformer at home classes', false, true],
  [`Unlimited live classes (up to ${LIVE_CLASSES_PLANNED} a week)`, false, true],
  ['Your personal plan, 4 to 12 weeks', false, true],
  ['Six programmes for your stage of life', false, true],
  ['Nutrition: recipes with videos, a weekly food plan, food diary and shopping lists', false, true],
  ['Daily recovery, sleep and effort scores', false, true],
  ['Levels, the weekly league, challenges and member rewards', false, true],
];

// The same rows, grouped by the first plan that includes them (for phones).
const COMPARE_GROUPS = [
  { title: 'Both memberships', note: 'Foundation and Inner Circle', rows: ROWS.filter(([, f]) => f).map(([label]) => label) },
  { title: 'Inner Circle', note: 'Everything above, plus', rows: ROWS.filter(([, f, ic]) => !f && ic).map(([label]) => label) },
];

const FAQ: [string, string][] = [
  ['Every 28 days or annual: what is the difference?', `Every 28 days is 13 payments in 52 weeks (${TIERS[0].yearAt28} for Foundation, ${TIERS[1].yearAt28} for Inner Circle). Annual is a yearly membership paid in one charge: ${TIERS[0].annual} for Foundation and ${TIERS[1].annual} for Inner Circle, which saves ${TIERS[0].annualSaving} and ${TIERS[1].annualSaving}. That is ${TIERS[0].annualMonthly} and ${TIERS[1].annualMonthly} a calendar month, with the full price billed yearly. You get the same membership either way.`],
  ['What happens after my free trial?', 'On day 8 your chosen membership starts and the first payment is taken: the first 28 days, or the full year if you chose annual. Cancel at any point in the first 7 days from My BAYSE and you pay nothing. The free trial is once per account.'],
  ['How do I cancel?', 'From My BAYSE → Membership, at any time. A membership paid every 28 days needs 28 days’ notice; if your next payment falls inside that notice you pay one last period and keep everything until it ends. An annual membership runs to the end of the year you have paid for and does not renew. The terms explain this with an example.'],
  ['Can I change membership or how I pay?', 'Yes. From My BAYSE → Membership you can move between Foundation and Inner Circle, or switch between paying every 28 days and annually.'],
  ['Can I book one live class without a membership?', `Yes. Choose a class on the timetable and pay ${SINGLE_CLASS_PRICE} when you book. It buys one place in that class. If you have never had a membership you can still start your 7-day free trial afterwards.`],
  ['I’m a BAYSE studio member. Do I pay?', 'Active £99 and £148 studio memberships include BAYSE Foundation at no extra cost. Inner Circle is £19.99 every 28 days, half the standard price. Enter the studio code your studio gives you in the app and your member price applies straight away.'],
  ['What if my studio membership ends?', 'We tell you at least 28 days ahead. Included Foundation access then ends, and a half-price Inner Circle membership is set to finish at the end of a paid period unless you choose a standard-price membership. We never raise what you pay without you agreeing to it.'],
  ['Do you offer private 1-to-1 sessions?', `Private video sessions are booked on their own, at ${PRIVATE_SESSION_PRICE} for 40 minutes. They are not part of a membership.`],
];

export default async function Pricing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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
  return (
    <SitePage>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(pricingJsonLd)} />
      <PageHero eyebrow="Pricing" title="7 days free. Then from £19.99." intro={`${STRAPLINE} Two memberships, paid ${BILLING} or once a year. New to BAYSE? Try either free for 7 days.`} image={PHOTO.core} cta={false} />

      {sp.from === 'black' && (
        // An old BAYSE Black link lands here.
        <p className={`${wrap} pt-8 text-sm`} role="status" data-black-retired><strong>BAYSE Black is no longer available to join.</strong> <span className="text-muted">Foundation and Inner Circle are our two online memberships. Private 1-to-1 sessions are booked on their own.</span></p>
      )}
      <PricingChooser trialEligible={trialEligible} signedIn={signedIn} singleClass={singleClass} />
      <ReviewsBadge />

      <section className={`${wrap} pb-12`}>
        <h2 className="text-[30px] sm:text-[40px]">Compare memberships</h2>
        {/* Phones: the same comparison as two short lists, so nothing runs off the screen */}
        <div className="mt-5 space-y-4 md:hidden" data-compare-mobile>
          {COMPARE_GROUPS.map((g) => (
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
              <tr className="border-b border-stone text-left"><th className="p-3 font-normal text-muted">What you get</th>{TIERS.map((t) => <th key={t.key} className="p-3 text-center font-bold uppercase">{t.name.replace('BAYSE ', '')}<br /><span className="text-xs font-normal normal-case text-muted">{t.price} every 28 days · {t.annual} a year</span></th>)}</tr>
            </thead>
            <tbody>
              {ROWS.map(([label, ...cols]) => (
                <tr key={label} className="border-t border-stone"><td className="p-3">{label}</td>{cols.map((on, i) => <td key={i} className="p-3 text-center"><Check on={on} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={`${wrap} grid gap-4 pb-12 md:grid-cols-2`}>
        <div className="border border-stone p-6">
          <p className="eyebrow">Community</p>
          <h3 className="mt-2 text-2xl font-bold uppercase">Both memberships include the community</h3>
          <p className="mt-3 text-muted">The BAYSE Club feed, a group for each BAYSE studio, and walking, padel and social groups that members set up and run themselves. It’s part of both memberships, not an extra.</p>
          <Link href="/the-community" className="mt-5 inline-flex min-h-[44px] items-center border border-white px-5 text-sm font-bold uppercase hover:bg-white hover:text-black">See the community</Link>
        </div>
        <div className="border border-stone p-6">
          <p className="eyebrow">1-to-1s</p>
          <h3 className="mt-2 text-2xl font-bold uppercase">Private video sessions</h3>
          <p className="mt-3 text-muted">40 minutes with a BAYSE instructor, just you. {PRIVATE_SESSION_PRICE} each, booked on their own. Free to cancel up to 12 hours before.</p>
          <Link href="/instructors" className="mt-5 inline-flex min-h-[44px] items-center border border-white px-5 text-sm font-bold uppercase hover:bg-white hover:text-black">Meet the instructors</Link>
        </div>
      </section>

      <CodesSection />

      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h2 className="text-[30px] sm:text-[40px]">Pricing questions</h2>
        <div className="mt-6 divide-y divide-stone border-y border-stone">
          {FAQ.filter(([q]) => singleClass || !q.includes('one live class')).map(([q, a]) => (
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
