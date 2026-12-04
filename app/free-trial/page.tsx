import Link from 'next/link';
import { SitePage } from '@/components/site/SitePage';
import { PageHero, Check } from '@/components/site/PageHero';
import { wrap, PHOTO, TrialCta } from '@/components/site/sections';
import { InvitedNote } from '@/components/site/InvitedNote';
import { TIERS, LIVE_CLASSES_PLANNED } from '@/lib/site/offer';
import { STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { getI18n } from '@/lib/i18n/server';
import { localise, tx } from '@/lib/i18n/translate';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('7-day free trial'), description: t('What’s included in The BAYSE Club 7-day free trial, how it works and what happens on day 8.') };
}

// What the free week includes depends on the plan chosen. Inner Circle is the one that shows off everything.
const INCLUDED = [
  tx('The workout builder, on both memberships'),
  tx('The community, General Chat, Circles and Clubs, on both memberships'),
  tx('Unlimited live classes (up to {live} a week) with Inner Circle'),
  tx('On-demand Pilates, your personal plan and stage-of-life programmes with Inner Circle'),
  tx('Nutrition: recipes with videos, your food plan and diary, with Inner Circle'),
  tx('Daily scores, levels and the weekly league with Inner Circle'),
];

const STEPS: [string, string][] = [
  [tx('Build your plan'), tx('Three quick questions about your goals, experience and time. About a minute.')],
  [tx('Health check'), tx('A few yes or no questions and our safety terms, so we can keep you safe.')],
  [tx('Create your account and pick a plan'), tx('Choose Foundation or Inner Circle, paid every 28 days or annually. Most people try Inner Circle, so the week includes everything. Your 7 days start now.')],
  [tx('Train'), tx('Start today’s class straight away. Try live classes, the builder, recipes and the community.')],
];

const WEEK: [string, string][] = [
  [tx('Day 1'), tx('Your first class from your plan, about 15 minutes.')],
  [tx('Day 2'), tx('Build a workout of your own, or try a live class.')],
  [tx('Day 3'), tx('Rest day: pick a recipe and add it to your shopping list.')],
  [tx('Day 4'), tx('Your second plan session. Say hello in the community.')],
  [tx('Day 5'), tx('Try a filmed class with one of our instructors.')],
  [tx('Day 6'), tx('Join a Circle or a Club near you.')],
  [tx('Day 7'), tx('Third session done. Check your weekly progress.')],
];

// Numbers and names that go into the wording above, in {curly brackets}.
const WORDS = { live: LIVE_CLASSES_PLANNED };

export default async function FreeTrial() {
  const { t, l, locale } = await getI18n();
  // Pounds on the English site, euros in the other languages.
  const currency = currencyForLocale(locale), P = STANDARD_MINOR[currency];
  const fmt = (minor: number) => money(minor, currency, locale);
  // The lists above are written in English; this is where they are put into the visitor's language.
  const included = localise(INCLUDED, t, WORDS);
  const steps = localise(STEPS, t, WORDS);
  const week = localise(WEEK, t, WORDS);
  return (
    <SitePage>
      <InvitedNote />
      <PageHero eyebrow={t('7-day free trial')} title={t('7 days. 100% free.')} intro={t('Try everything in your chosen plan for a week. Cancel in a couple of taps before day 8 and you pay nothing.')} image={PHOTO.selfie} />

      <section className={`${wrap} grid gap-10 py-12 md:grid-cols-2`}>
        <div>
          <h2 className="text-[30px] sm:text-[40px]">{t('What’s included')}</h2>
          <ul className="mt-5 space-y-3">{included.map((i) => <li key={i} className="flex gap-3 text-[16px]"><Check />{i}</li>)}</ul>
        </div>
        <div>
          <h2 className="text-[30px] sm:text-[40px]">{t('How it works')}</h2>
          <ol className="mt-5 space-y-4">
            {steps.map(([title, d], i) => (
              <li key={title} className="flex gap-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center border border-white text-sm font-bold">{i + 1}</span><span><b>{title}</b><br /><span className="text-sm text-muted">{d}</span></span></li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${wrap} pb-12`}>
        <h2 className="text-[30px] sm:text-[40px]">{t('A week that shows you what it’s like')}</h2>
        <div className="mt-5 grid gap-px border border-stone bg-stone sm:grid-cols-7">
          {week.map(([d, text]) => <div key={d} className="bg-bg p-4"><p className="text-xs font-bold uppercase">{d}</p><p className="mt-2 text-sm text-muted">{text}</p></div>)}
        </div>
        <p className="mt-2 text-xs text-muted">{t('An example. Your plan sets the real sessions.')}</p>
      </section>

      <section className={`${wrap} pb-12`}>
        <div className="border-2 border-white p-6 sm:p-10">
          <h2 className="text-[30px] sm:text-[40px]">{t('What happens on day 8')}</h2>
          <p className="mt-3 max-w-[60ch] text-muted">{t('Your membership starts and the first payment is taken: the first 28 days, or the full year if you chose annual. After that it renews until you cancel.')}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {TIERS.map((tier) => <div key={tier.key} className="border border-stone p-4"><p className="font-bold uppercase">{tier.name}</p><p className="mt-1 text-2xl font-bold">{fmt(P[tier.key]['28_days'])}</p><p className="text-xs text-muted">{t('every 28 days after your free week, or {annual} a year', { annual: fmt(P[tier.key].year) })}</p></div>)}
          </div>
          <p className="mt-4 text-sm text-muted">{t('Cancel any time during the 7 days from My BAYSE → Membership and you won’t be charged. Qualifying BAYSE studio members get Foundation included and don’t need a trial.')} <Link href={l('/pricing')} className="underline">{t('Full pricing')}</Link> · <Link href={l('/terms')} className="underline">{t('Terms')}</Link></p>
        </div>
      </section>
      <TrialCta />
    </SitePage>
  );
}
