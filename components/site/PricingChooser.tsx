'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { TIERS, BILLING, STUDIO_NOTE, type Tier } from '@/lib/site/offer';
import { ANNUAL_OFFER, ANNUAL_SAVING_NOTE, INTERVAL_LABEL, PLAN_COOKIE, PLAN_COOKIE_MINUTES, annualSaving, monthlyEquivalent, planChoiceValue, yearAt28DayRate, type BillingInterval } from '@/lib/billing/offer-math';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { useI18n } from '@/lib/i18n/client';
import { planCtaText } from '@/lib/billing/offer-text';

// Online membership: two cards, BAYSE Foundation and BAYSE Inner Circle, with a billing switch between
// "Every 28 days" and "Annual", in that order. Every 28 days is selected to begin with (owner, 3 Dec 2026).
// Below the memberships sits "Pay as you go": a single live class, shown while those sales are switched on.
// The page still asks one question first: are you a BAYSE studio member? (owner's choice, 19 Nov 2026)
// Studio member prices are every 28 days only, so the billing switch is not shown to them.
// Before anyone answers (and without JavaScript) the standard every-28-days prices show.

const Tick = () => (
  <svg viewBox="0 0 16 16" aria-hidden className="mt-[3px] h-4 w-4 shrink-0"><circle cx="8" cy="8" r="8" fill="rgb(var(--muted))" /><path d="M4.5 8.2l2.2 2.2 4.8-4.8" fill="none" stroke="#000" strokeWidth="1.8" /></svg>
);

/** Remembers the plan and billing interval through sign-up. Only a preference: the server picks the price. */
function rememberChoice(plan: Tier['key'], interval: BillingInterval) {
  try {
    document.cookie = `${PLAN_COOKIE}=${planChoiceValue({ plan, interval })}; path=/; max-age=${PLAN_COOKIE_MINUTES * 60}; samesite=lax${window.location.protocol === 'https:' ? '; secure' : ''}`;
  } catch { /* cookies off: sign-up still works, the member picks again at the payment step */ }
}

type CardProps = {
  t: Tier;
  /** Show the studio member price and wording (every 28 days only). */
  studio?: boolean;
  interval?: BillingInterval;
  /** false for someone signed in who has had a membership before: no second free trial is promised. */
  trialEligible?: boolean;
  /** Signed in with an account: go straight to the payment step. */
  signedIn?: boolean;
};

// The translator is called `tr` in this file because `t` is already the plan (tier) on a card.
/** One plan, with its full price and billing interval beside the button. */
export function PlanCard({ t, studio = false, interval = '28_days', trialEligible = true, signedIn = false }: CardProps) {
  const { t: tr, locale } = useI18n();
  const featured = t.key === 'club', free = studio && t.key === 'essential';
  const annual = !studio && interval === 'year';
  // Pounds on the English site, euros in the other languages. Studio member prices are pounds only.
  const currency = studio ? 'gbp' : currencyForLocale(locale);
  const fmt = (minor: number) => money(minor, currency, locale);
  const every28 = STANDARD_MINOR[currency][t.key]['28_days'], yearly = STANDARD_MINOR[currency][t.key].year;
  const pence = annual ? yearly : every28;
  // The same figures the pound cards have always shown, worked out from this currency's prices.
  const price = studio ? t.price : fmt(every28), yearPrice = fmt(yearly);
  const highlight = studio ? tr(t.studioHighlight) : annual ? tr('Save {amount} a year', { amount: fmt(annualSaving(every28, yearly)) })
    : t.highlight ? tr('The full BAYSE Club for {price} a day', { price: fmt(Math.round(every28 / 28)) }) : '';
  const cta = planCtaText(tr, t.name, pence, annual ? 'year' : '28_days', trialEligible ? 7 : 0, fmt);
  const href = signedIn ? `/join?plan=${t.key}&billing=${annual ? 'year' : '28_days'}` : '/start/welcome';
  return (
    <div className={`relative flex min-w-0 flex-col gap-3 p-6 ${featured ? 'border-2 border-white bg-surface md:-my-3 md:py-9' : 'border border-stone'}`}
      {...(studio ? { 'data-studio-plan-card': true } : { 'data-plan-card': t.key, 'data-interval': annual ? 'year' : '28_days' })}>
      {featured ? <p className="self-start bg-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-black">{annual ? tr('Most popular · best value') : tr('Most popular')}</p>
        : <p className="text-xs font-bold uppercase text-muted">{tr(t.tagline)}</p>}
      <p className="text-2xl font-bold uppercase">{t.name}</p>
      <p data-price>
        <span className="text-[40px] font-bold leading-none">{studio ? tr(t.studioPrice) : annual ? yearPrice : price}</span>{' '}
        {free ? <span className="text-sm text-muted">{tr('usually')} <span className="line-through">{price}</span></span>
          : annual ? <span className="text-sm text-muted">{tr('a year · billed yearly')}</span>
          : <span className="text-sm text-muted">{tr(BILLING)}{studio ? <> · {tr('usually')} <span className="line-through">{price}</span></> : null}</span>}
      </p>
      {annual && <p className="-mt-1 text-sm text-muted">{tr('Works out at {monthly} a calendar month. The full {annual} is billed once a year.', { monthly: fmt(monthlyEquivalent(yearly)), annual: yearPrice })}</p>}
      {highlight && <p className={`px-3 py-2 text-sm font-bold ${featured ? 'bg-white text-black' : 'border border-stone'}`}>{highlight}</p>}
      {annual && <p className="-mt-1 text-xs text-muted">{tr('{annual} against {total} for 13 payments of {price}.', { annual: yearPrice, total: fmt(yearAt28DayRate(every28)), price })}</p>}
      <p className="text-sm text-muted">{tr(t.bestFor)}</p>
      <ul className="flex-1 space-y-2 text-[15px]">
        {(t.items as readonly string[]).map((i) => <li key={i} className="flex gap-3"><Tick />{tr(i)}</li>)}
      </ul>
      <div className="mt-2">
        <Link href={free ? '/start/welcome' : href} onClick={() => { if (!studio) rememberChoice(t.key, annual ? 'year' : '28_days'); }}
          className={`inline-flex min-h-[48px] w-full items-center justify-center px-5 text-sm font-bold uppercase ${featured ? 'bg-white text-black hover:opacity-90' : 'border border-white hover:bg-white hover:text-black'}`} data-plan-cta>
          {free ? tr('Create my free account') : studio ? tr('Start {n} days free', { n: 7 }) : cta.button}
        </Link>
        {/* The full price and how often it is taken, right beside the button. */}
        <p className="mt-2 text-center text-sm" data-plan-terms>
          {free ? tr('Included with your studio membership') : studio ? tr('{n} days free, then {price} billed every 28 days', { n: 7, price: t.studioPrice }) : cta.line}
        </p>
      </div>
    </div>
  );
}

type Answer = 'yes' | 'no' | null;

const choice = (on: boolean) =>
  `flex min-h-[64px] flex-col items-center justify-center px-4 py-2 text-center uppercase ${on ? 'bg-white text-black' : 'border border-white hover:bg-white hover:text-black'}`;

/** The billing switch: every 28 days first, then Annual. Both are always visible; Annual carries the offer line. */
function BillingToggle({ interval, onChange }: { interval: BillingInterval; onChange: (i: BillingInterval) => void }) {
  const { t: tr } = useI18n();
  return (
    <div className="mt-6" data-billing-toggle>
      <div className="grid grid-cols-2 gap-3 sm:max-w-xl" role="group" aria-label={tr('How would you like to pay?')}>
        {(['28_days', 'year'] as const).map((i) => (
          <button key={i} type="button" aria-pressed={interval === i} onClick={() => onChange(i)} className={choice(interval === i)} data-billing={i}>
            <span className="text-base font-bold">{tr(INTERVAL_LABEL[i])}</span>
            <span className="text-[11px] normal-case opacity-80">{i === 'year' ? tr(ANNUAL_OFFER) : tr('13 payments a year')}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** `studio` is kept for older callers; both pages show the same question. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function PricingChooser({ studio: _layout = 'full', trialEligible = true, signedIn = false, singleClass = false }: { studio?: 'full' | 'summary'; trialEligible?: boolean; signedIn?: boolean; singleClass?: boolean }) {
  const { t: tr, l, locale } = useI18n();
  // Pay as you go, in the visitor's currency: what one class costs, and how that compares with Inner Circle.
  const currency = currencyForLocale(locale);
  const fmt = (minor: number) => money(minor, currency, locale);
  const oneClass = DROP_IN_MINOR[currency], innerCircle = STANDARD_MINOR[currency].club['28_days'];
  const classesForOne = Math.floor(innerCircle / oneClass);
  const [answer, setAnswer] = useState<Answer>(null);
  const [interval, setBilling] = useState<BillingInterval>('28_days');

  // A link straight to member prices (/pricing#studio-members) opens on them; #annual opens on the annual prices.
  useEffect(() => {
    if (window.location.hash === '#studio-members') setAnswer('yes');
    if (window.location.hash === '#new') setAnswer('no');
    if (window.location.hash === '#every-28-days') setBilling('28_days');
    if (window.location.hash === '#annual') setBilling('year');
  }, []);

  const studio = answer === 'yes';

  return (
    <section id="prices" className="mx-auto w-full max-w-5xl scroll-mt-28 px-4 py-12 sm:px-6">
      <p className="eyebrow">{tr('Membership')}</p>
      <div className="mt-3 border border-stone p-5 sm:p-6" data-studio-question>
        <h2 className="text-[26px] sm:text-[34px]">{tr('Are you a BAYSE studio member?')}</h2>
        <p className="mt-2 max-w-[60ch] text-sm text-muted">{tr('That’s a £99 or £148 membership at one of our reformer studios. It changes what you pay here.')}</p>
        <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label={tr('Are you a BAYSE studio member?')}>
          <button type="button" aria-pressed={studio} onClick={() => setAnswer('yes')} className={choice(studio)} data-answer="yes">
            <span className="text-base font-bold">{tr('Yes')}</span>
            <span className="text-[11px] normal-case opacity-80">{tr('I train at a BAYSE studio')}</span>
          </button>
          <button type="button" aria-pressed={answer === 'no'} onClick={() => setAnswer('no')} className={choice(answer === 'no')} data-answer="no">
            <span className="text-base font-bold">{tr('No')}</span>
            <span className="text-[11px] normal-case opacity-80">{tr('I’m new to BAYSE')}</span>
          </button>
        </div>
      </div>

      <div aria-live="polite" className="mt-10">
        {studio ? (
          <div id="studio-members" className="scroll-mt-28">
            <p className="eyebrow">{tr('Studio member prices')}</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">{tr('Foundation is on us. Inner Circle is half price.')}</h2>
            <p className="mt-3 max-w-[60ch] text-muted">{tr('For as long as your studio membership is active. Inner Circle still starts with 7 days free. Studio member prices are billed every 28 days.')}</p>
            <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-stretch">
              {TIERS.map((t) => <PlanCard key={t.key} t={t} studio />)}
            </div>
            <ol className="mt-8 grid gap-3 text-sm sm:grid-cols-3">
              {[tr('Create your free account.'), tr('Enter the studio code your studio gives you in You → Membership.'), tr('Foundation switches on free and your member price appears.')].map((step, i) => (
                <li key={step} className="flex gap-3 border border-stone p-4"><span className="font-bold">{i + 1}</span><span className="text-muted">{step}</span></li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted">{tr('No code? Ask at your studio, or pick your studio in You → Membership and your studio team will confirm you.')} {tr(STUDIO_NOTE)} {tr('Promotion codes can’t be added to member prices.')}</p>
          </div>
        ) : (
          <div id="new" className="scroll-mt-28">
            <p className="eyebrow">{answer === 'no' ? tr('New to BAYSE') : 'The BAYSE Club'}</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">{tr('Online membership')}</h2>
            <p className="mt-3 max-w-[60ch] text-muted">{tr('Join from anywhere in the UK.')} {trialEligible ? `${tr('Every membership starts with 7 days free.')} ` : ''}{tr('Most members choose Inner Circle: it is the one with live classes, on-demand Pilates, your plan, nutrition and progress.')}</p>
            <BillingToggle interval={interval} onChange={setBilling} />
            <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-stretch">
              {TIERS.map((t) => <PlanCard key={t.key} t={t} interval={interval} trialEligible={trialEligible} signedIn={signedIn} />)}
            </div>
            <p className="mt-6 text-xs text-muted" data-saving-note>
              {interval === 'year'
                ? <>{tr(ANNUAL_SAVING_NOTE)} {tr('Annual is a yearly membership paid in one charge.')} </>
                : <>{tr('13 payments a year.')} </>}
              <Link href={l('/free-trial')} className="underline">{tr('What’s in the free trial')}</Link> · <Link href={l('/terms')} className="underline">{tr('Terms')}</Link>
            </p>
          </div>
        )}
        {singleClass && (
          // Pay as you go: one live class at a time, with no membership. Shown while single-class sales are on.
          <div id="pay-as-you-go" className="mt-12 scroll-mt-28 border-t border-stone pt-10" data-payg>
            <p className="eyebrow">{tr('Pay as you go')}</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">{tr('Single live class')}</h2>
            <p className="mt-3 max-w-[60ch] text-muted">{tr('No membership and nothing renews. Pick a class on the timetable, pay when you book and join it live on the day.')}</p>
            <div className="mt-6 border border-stone p-5 sm:max-w-xl sm:p-6">
              <p><span className="text-[40px] font-bold leading-none">{fmt(oneClass)}</span> <span className="text-sm text-muted">{tr('a class · paid when you book')}</span></p>
              <ul className="mt-4 space-y-2 text-sm">
                <li className="flex gap-2"><Tick /><span>{tr('One place in one live class with a BAYSE instructor')}</span></li>
                <li className="flex gap-2"><Tick /><span>{tr('Live classes only: on-demand, your plan, nutrition, progress and the community come with a membership')}</span></li>
              </ul>
              <Link href={l('/live-classes#book-a-class')} className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center border border-white px-6 text-sm font-bold uppercase hover:bg-white hover:text-black" data-single-class-link>{tr('Book a single live class')} · {fmt(oneClass)}</Link>
              <p className="mt-4 text-xs text-muted" data-payg-compare>{tr('{n} single classes come to {total}. Inner Circle is {price} every 28 days, with unlimited live classes.', { n: classesForOne, total: fmt(classesForOne * oneClass), price: fmt(innerCircle) })} {tr('Take three live classes a week and each one works out at {price}.', { price: fmt(Math.round(innerCircle / 12)) })}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
