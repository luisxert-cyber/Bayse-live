'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { TIERS, BILLING, STUDIO_NOTE, SINGLE_CLASS_LINK, SINGLE_CLASS_PRICE, type Tier } from '@/lib/site/offer';
import { PITCH } from '@/lib/live/membership-pitch';
import { ANNUAL_OFFER, ANNUAL_SAVING_NOTE, INTERVAL_LABEL, PLAN_COOKIE, PLAN_COOKIE_MINUTES, STANDARD_PENCE, planChoiceValue, planCta, type BillingInterval } from '@/lib/billing/offer-math';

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

/** One plan, with its full price and billing interval beside the button. */
export function PlanCard({ t, studio = false, interval = '28_days', trialEligible = true, signedIn = false }: CardProps) {
  const featured = t.key === 'club', free = studio && t.key === 'essential';
  const annual = !studio && interval === 'year';
  const pence = STANDARD_PENCE[t.key][annual ? 'year' : '28_days'];
  const highlight = studio ? t.studioHighlight : annual ? `Save ${t.annualSaving} a year` : t.highlight;
  const cta = planCta(t.name, pence, annual ? 'year' : '28_days', trialEligible ? 7 : 0);
  const href = signedIn ? `/join?plan=${t.key}&billing=${annual ? 'year' : '28_days'}` : '/start/welcome';
  return (
    <div className={`relative flex min-w-0 flex-col gap-3 p-6 ${featured ? 'border-2 border-white bg-surface md:-my-3 md:py-9' : 'border border-stone'}`}
      {...(studio ? { 'data-studio-plan-card': true } : { 'data-plan-card': t.key, 'data-interval': annual ? 'year' : '28_days' })}>
      {featured ? <p className="self-start bg-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-black">{annual ? 'Most popular · best value' : 'Most popular'}</p>
        : <p className="text-xs font-bold uppercase text-muted">{t.tagline}</p>}
      <p className="text-2xl font-bold uppercase">{t.name}</p>
      <p data-price>
        <span className="text-[40px] font-bold leading-none">{studio ? t.studioPrice : annual ? t.annual : t.price}</span>{' '}
        {free ? <span className="text-sm text-muted">usually <span className="line-through">{t.price}</span></span>
          : annual ? <span className="text-sm text-muted">a year · billed yearly</span>
          : <span className="text-sm text-muted">{BILLING}{studio ? <> · usually <span className="line-through">{t.price}</span></> : null}</span>}
      </p>
      {annual && <p className="-mt-1 text-sm text-muted">Works out at {t.annualMonthly} a calendar month. The full {t.annual} is billed once a year.</p>}
      {highlight && <p className={`px-3 py-2 text-sm font-bold ${featured ? 'bg-white text-black' : 'border border-stone'}`}>{highlight}</p>}
      {annual && <p className="-mt-1 text-xs text-muted">{t.annual} against {t.yearAt28} for 13 payments of {t.price}.</p>}
      <p className="text-sm text-muted">{t.bestFor}</p>
      <ul className="flex-1 space-y-2 text-[15px]">
        {(t.items as readonly string[]).map((i) => <li key={i} className="flex gap-3"><Tick />{i}</li>)}
      </ul>
      <div className="mt-2">
        <Link href={free ? '/start/welcome' : href} onClick={() => { if (!studio) rememberChoice(t.key, annual ? 'year' : '28_days'); }}
          className={`inline-flex min-h-[48px] w-full items-center justify-center px-5 text-sm font-bold uppercase ${featured ? 'bg-white text-black hover:opacity-90' : 'border border-white hover:bg-white hover:text-black'}`} data-plan-cta>
          {free ? 'Create my free account' : studio ? 'Start 7 days free' : cta.button}
        </Link>
        {/* The full price and how often it is taken, right beside the button. */}
        <p className="mt-2 text-center text-sm" data-plan-terms>
          {free ? 'Included with your studio membership' : studio ? `7 days free, then ${t.studioPrice} billed every 28 days` : cta.line}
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
  return (
    <div className="mt-6" data-billing-toggle>
      <div className="grid grid-cols-2 gap-3 sm:max-w-xl" role="group" aria-label="How would you like to pay?">
        {(['28_days', 'year'] as const).map((i) => (
          <button key={i} type="button" aria-pressed={interval === i} onClick={() => onChange(i)} className={choice(interval === i)} data-billing={i}>
            <span className="text-base font-bold">{INTERVAL_LABEL[i]}</span>
            <span className="text-[11px] normal-case opacity-80">{i === 'year' ? ANNUAL_OFFER : '13 payments a year'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** `studio` is kept for older callers; both pages show the same question. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function PricingChooser({ studio: _layout = 'full', trialEligible = true, signedIn = false, singleClass = false }: { studio?: 'full' | 'summary'; trialEligible?: boolean; signedIn?: boolean; singleClass?: boolean }) {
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
      <p className="eyebrow">Membership</p>
      <div className="mt-3 border border-stone p-5 sm:p-6" data-studio-question>
        <h2 className="text-[26px] sm:text-[34px]">Are you a BAYSE studio member?</h2>
        <p className="mt-2 max-w-[60ch] text-sm text-muted">That’s a £99 or £148 membership at one of our reformer studios. It changes what you pay here.</p>
        <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="Are you a BAYSE studio member?">
          <button type="button" aria-pressed={studio} onClick={() => setAnswer('yes')} className={choice(studio)} data-answer="yes">
            <span className="text-base font-bold">Yes</span>
            <span className="text-[11px] normal-case opacity-80">I train at a BAYSE studio</span>
          </button>
          <button type="button" aria-pressed={answer === 'no'} onClick={() => setAnswer('no')} className={choice(answer === 'no')} data-answer="no">
            <span className="text-base font-bold">No</span>
            <span className="text-[11px] normal-case opacity-80">I’m new to BAYSE</span>
          </button>
        </div>
      </div>

      <div aria-live="polite" className="mt-10">
        {studio ? (
          <div id="studio-members" className="scroll-mt-28">
            <p className="eyebrow">Studio member prices</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">Foundation is on us. Inner Circle is half price.</h2>
            <p className="mt-3 max-w-[60ch] text-muted">For as long as your studio membership is active. Inner Circle still starts with 7 days free. Studio member prices are billed every 28 days.</p>
            <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-stretch">
              {TIERS.map((t) => <PlanCard key={t.key} t={t} studio />)}
            </div>
            <ol className="mt-8 grid gap-3 text-sm sm:grid-cols-3">
              {['Create your free account.', 'Enter the studio code your studio gives you in You → Membership.', 'Foundation switches on free and your member price appears.'].map((step, i) => (
                <li key={step} className="flex gap-3 border border-stone p-4"><span className="font-bold">{i + 1}</span><span className="text-muted">{step}</span></li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted">No code? Ask at your studio, or pick your studio in You → Membership and your studio team will confirm you. {STUDIO_NOTE} Promotion codes can’t be added to member prices.</p>
          </div>
        ) : (
          <div id="new" className="scroll-mt-28">
            <p className="eyebrow">{answer === 'no' ? 'New to BAYSE' : 'The BAYSE Club'}</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">Online membership</h2>
            <p className="mt-3 max-w-[60ch] text-muted">Join from anywhere in the UK. {trialEligible ? 'Every membership starts with 7 days free. ' : ''}Most members choose Inner Circle: it is the one with live classes, on-demand Pilates, your plan, nutrition and progress.</p>
            <BillingToggle interval={interval} onChange={setBilling} />
            <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-stretch">
              {TIERS.map((t) => <PlanCard key={t.key} t={t} interval={interval} trialEligible={trialEligible} signedIn={signedIn} />)}
            </div>
            <p className="mt-6 text-xs text-muted" data-saving-note>
              {interval === 'year'
                ? <>{ANNUAL_SAVING_NOTE} Annual is a yearly membership paid in one charge. </>
                : <>13 payments a year. </>}
              <Link href="/free-trial" className="underline">What’s in the free trial</Link> · <Link href="/terms" className="underline">Terms</Link>
            </p>
          </div>
        )}
        {singleClass && (
          // Pay as you go: one live class at a time, with no membership. Shown while single-class sales are on.
          <div id="pay-as-you-go" className="mt-12 scroll-mt-28 border-t border-stone pt-10" data-payg>
            <p className="eyebrow">Pay as you go</p>
            <h2 className="mt-2 text-[30px] sm:text-[40px]">Single live class</h2>
            <p className="mt-3 max-w-[60ch] text-muted">No membership and nothing renews. Pick a class on the timetable, pay when you book and join it live on the day.</p>
            <div className="mt-6 border border-stone p-5 sm:max-w-xl sm:p-6">
              <p><span className="text-[40px] font-bold leading-none">{SINGLE_CLASS_PRICE}</span> <span className="text-sm text-muted">a class · paid when you book</span></p>
              <ul className="mt-4 space-y-2 text-sm">
                <li className="flex gap-2"><Tick /><span>One place in one live class with a BAYSE instructor</span></li>
                <li className="flex gap-2"><Tick /><span>Live classes only: on-demand, your plan, nutrition, progress and the community come with a membership</span></li>
              </ul>
              <Link href="/live-classes#book-a-class" className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center border border-white px-6 text-sm font-bold uppercase hover:bg-white hover:text-black" data-single-class-link>{SINGLE_CLASS_LINK}</Link>
              <p className="mt-4 text-xs text-muted" data-payg-compare>{PITCH.maths} {PITCH.perClass}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
