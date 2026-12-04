import Link from 'next/link';
import { buttonClass } from '@/components/ui';
import { LIVE_CLASSES_PER_WEEK, LIVE_CLASS_MINUTES, LIVE_CLASSES_PLANNED, LIVE_CLASS_STRUCTURE, PROGRAMMES, CLUBS, FAQS, TIERS } from '@/lib/site/offer';
import { ClassLibrary } from '@/components/site/ClassLibrary';
import { FreeClassButton } from '@/components/site/FreeClassButton';
import { HeroInstructor } from '@/components/site/HeroInstructor';
import { SixFeatures } from '@/components/site/SixFeatures';
import { createClient } from '@/lib/supabase/server';
import type { TimetableClass } from '@/lib/site/timetable';
import { LiveTimetable } from '@/components/site/LiveTimetable';
import { publicBookPath } from '@/lib/live/drop-in';
import { sessionId } from '@/lib/live/session';
import { Icon } from '@/components/site/Graphics';
import { PlanCard } from '@/components/site/PricingChooser';
import { recordCompletion } from '@/app/(member)/train/actions';
import { getI18n } from '@/lib/i18n/server';
import { annualSaving } from '@/lib/billing/offer-math';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { HTML_LANG } from '@/lib/i18n/config';

// Website sections, shared by the home page and the dedicated pages (Live, Classes, Programmes, Community, Membership, Questions).
export const PHOTO = {
  hero: '/images/studio-bird-dog.webp',
  plank: '/images/studio-side-plank.webp',
  core: '/images/studio-mat-core.webp',
  selfie: '/images/community-selfie.webp',
  sign: '/images/community-studio-sign.webp',
  friends: '/images/community-friends.webp',
};
export const wrap = 'mx-auto w-full max-w-5xl px-4 sm:px-6';
export const Tick = () => (
  <svg viewBox="0 0 16 16" aria-hidden className="mt-[3px] h-4 w-4 shrink-0"><circle cx="8" cy="8" r="8" fill="rgb(var(--muted))" /><path d="M4.5 8.2l2.2 2.2 4.8-4.8" fill="none" stroke="#000" strokeWidth="1.8" /></svg>
);
const Eyebrow = ({ children }: { children: React.ReactNode }) => <p className="eyebrow">{children}</p>;
const Rule = () => <hr className="border-stone" />;
const CLUB_ICONS = [Icon.padel, Icon.walk, Icon.coffee, Icon.circle];

export async function LiveSection() {
  // One class costs £9.99, or €11.99 for visitors reading in a euro language.
  const { locale, t, l } = await getI18n();
  const singlePrice = money(DROP_IN_MINOR[currencyForLocale(locale)], currencyForLocale(locale), locale);
  const supabase = await createClient();
  const [{ data }, { data: coming }] = await Promise.all([supabase.rpc('public_timetable'), supabase.rpc('public_live_schedule', { p_days: 7 })]);
  const classes = (data ?? []) as TimetableClass[];
  // The next week of classes by date, each bookable on its own without a membership.
  type Upcoming = { class_id: string; class_date: string; starts_ts: string; name: string; minutes: number; level: string | null; instructors: string[] };
  const upcoming = ((coming ?? []) as Upcoming[]).slice(0, 12);
  // Written the way each language writes dates (English keeps the 12-hour clock). Still UK time, and labelled so.
  const dayTime = (ts: string) => new Intl.DateTimeFormat(HTML_LANG[locale], { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: locale === 'en' }).format(new Date(ts));
  const live = classes.filter((c) => c.status === 'live').length || LIVE_CLASSES_PER_WEEK;
  const total = classes.length || LIVE_CLASSES_PLANNED;
  return (
    <>
        {/* Live classes: what runs now, and what is coming */}
        <section id="live" className={`${wrap} scroll-mt-28 py-14`}>
          <div className="grid items-start gap-10 md:grid-cols-2">
            <div>
              <Eyebrow>{t('Live classes')}</Eyebrow>
              <h2 className="mt-3 text-[32px] sm:text-[40px]">{t('Up to {n} live classes per week', { n: total })}</h2>
              <p className="mt-4 text-muted">{t('Enjoy {live} live instructor-led classes every week right now. We’re growing to {total} weekly sessions, with even more Pilates, strength, mobility and specialist classes to fit your lifestyle.', { live, total })}</p>
              <ul className="mt-5 space-y-2.5 text-[15px]">
                {[t('{live} classes a week available now, {minutes} minutes each', { live, minutes: LIVE_CLASS_MINUTES }), t(LIVE_CLASS_STRUCTURE), t('Early mornings, lunchtimes, afternoons and evenings'), t('Camera on for feedback, or off'), t('Most classes need just a mat')].map((line) => <li key={line} className="flex gap-3"><Tick />{line}</li>)}
              </ul>
            </div>
            <figure className="border border-stone">
              <img src={PHOTO.plank} alt={t('A BAYSE instructor teaching a side plank')} className="aspect-[4/3] w-full object-cover" style={{ objectPosition: '50% 40%' }} />
              <figcaption className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-muted"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-white" />{t('Live, inside BAYSE')}</span><span>{LIVE_CLASS_MINUTES} min</span></figcaption>
            </figure>
          </div>
          <div className="mt-12 mb-4 flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-2xl uppercase">{t('The weekly timetable')}</h3>
            <p className="text-sm text-muted">{t('All {n} min · UK time', { n: LIVE_CLASS_MINUTES })}</p>
          </div>
          {classes.length > 0 ? <LiveTimetable classes={classes} /> : <p className="border border-dashed border-stone p-6 text-center text-sm text-muted">{t('The timetable is loading. Please refresh.')}</p>}
          <p className="mt-3 text-xs text-muted">{t('Coming soon classes are not bookable yet. Tap Notify me and we’ll let you know in the app when one launches. Join live classes from your phone, tablet or laptop.')}</p>

          {upcoming.length > 0 && (
            <div id="book-a-class" className="mt-12 scroll-mt-28" data-single-classes>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <h3 className="text-2xl uppercase">{t('Book a single live class')}</h3>
                <p className="text-sm text-muted">{t('{price} a class · no membership needed', { price: singlePrice })}</p>
              </div>
              <p className="mb-4 max-w-[62ch] text-sm text-muted">{t('Pick a class, pay {price} when you book and join it here on the day. Every live class is included with Inner Circle.', { price: singlePrice })}</p>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {upcoming.map((c) => (
                  <li key={`${c.class_id}-${c.class_date}`} className="flex flex-col gap-2 border border-stone p-4" data-single-class>
                    <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{t('{when} UK', { when: dayTime(c.starts_ts) })}</p>
                    <p className="text-xl font-bold uppercase leading-tight">{c.name}</p>
                    <p className="text-sm">{t('{n} minutes', { n: c.minutes })} · {t(c.level ?? 'All levels')}</p>
                    <p className="text-xs text-muted">{c.instructors.length > 0 ? t('With {names}', { names: new Intl.ListFormat(HTML_LANG[locale], { style: 'long', type: 'conjunction' }).format(c.instructors) }) : t('With a BAYSE instructor')}</p>
                    {/* A plain link: this address remembers the class, then goes to sign-in or straight to payment. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href={publicBookPath(sessionId(c.class_id, c.class_date))} rel="nofollow" className="mt-auto inline-flex min-h-[44px] w-full items-center justify-center border border-white px-4 text-center text-xs font-bold uppercase hover:bg-white hover:text-black">{t('Book this live class')} · {singlePrice}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

    </>
  );
}

export async function ClassesSection({ member }: { member: boolean }) {
  const { t } = await getI18n();
  return (
    <>
        {/* On demand: the real, playable library */}
        <section id="classes" className={`${wrap} scroll-mt-28 py-14`}>
          <div className="grid items-center gap-8 md:grid-cols-[1fr_0.9fr]">
            <div>
              <Eyebrow>{t('On demand')}</Eyebrow>
              <h2 className="mt-3 text-[32px] sm:text-[40px]">{t('Train whenever suits you')}</h2>
              <p className="mt-4 max-w-[52ch] text-muted">{t('Follow-along classes with a timer and voice cues, whenever suits you. Today’s class is free.')}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <FreeClassButton className={buttonClass('primary')}>{t('Play today’s class')}</FreeClassButton>
                <Link href={member ? '/train/build' : '/try'} className={buttonClass('secondary')}>{member ? t('Build your own workout') : t('See how the workout builder works')}</Link>
              </div>
            </div>
            <HeroInstructor />
          </div>
          <div className="mt-10"><ClassLibrary preview signedIn={member} onRecord={member ? recordCompletion : undefined} /></div>
        </section>

    </>
  );
}

export async function PlansSection() {
  const { t } = await getI18n();
  return (
    <>
        {/* Your plan */}
        <section id="plans" className={`${wrap} scroll-mt-28 py-14`}>
          <div className="grid items-center gap-10 md:grid-cols-2">
            <div>
              <Eyebrow>{t('Your plan')}</Eyebrow>
              <h2 className="mt-3 text-[32px] sm:text-[40px]">{t('A clear path, built from your answers')}</h2>
              <p className="mt-4 text-muted">{t('Tell us your goals, experience, equipment and how many sessions a week are realistic. We recommend a programme, explain why, and set out each week for you.')}</p>
            </div>
            <div className="border border-stone bg-surface p-5">
              <div className="flex items-start justify-between gap-4">
                <div><p className="eyebrow">{t('Example programme')}</p><p className="mt-1 text-xl font-bold">Strong &amp; Sculpt</p></div>
                <p className="font-display text-[34px] font-bold leading-none text-muted">{t('8 wks')}</p>
              </div>
              <ol className="mt-4 space-y-3 text-sm">
                {[[t('Week {n}', { n: 1 }), t('Foundations of strength'), 100], [t('Week {n}', { n: 2 }), t('Add light weights'), 70], [t('Week {n}', { n: 3 }), t('Build the burn'), 0], [t('Week {n}', { n: 4 }), t('Recovery week'), 0]].map(([w, title, v]) => (
                  <li key={w as string} className="grid grid-cols-[56px_1fr] items-center gap-2"><span className="text-muted">{w}</span><span>{title}<span className="mt-1.5 block h-1 bg-stone"><span className="block h-full bg-white" style={{ width: `${v}%` }} /></span></span></li>
                ))}
              </ol>
            </div>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PROGRAMMES.map((p) => (
              <article key={p.name} className="border border-stone p-5">
                <h3 className="text-xl">{p.name}</h3>
                <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-muted">{t(p.weeks)}</p>
                <p className="mt-2 text-[15px] text-muted">{t(p.for)}</p>
              </article>
            ))}
          </div>
          <Link href="/start/welcome" className={`${buttonClass('primary')} mt-7`}>{t('Build my plan')}</Link>
        </section>

    </>
  );
}

export async function FeaturesSection() {
  const { t } = await getI18n();
  return (
    <>
        {/* What makes BAYSE different: the six BAYSE experiences */}
        <Rule />
        <section id="different" className={`${wrap} scroll-mt-28 py-14`}>
          <Eyebrow>{t('More than a Pilates subscription')}</Eyebrow>
          <h2 className="mt-3 max-w-[20ch] text-[32px] sm:text-[40px]">{t('Everything you need, in one app')}</h2>
          <p className="mt-2 text-sm text-muted sm:hidden">{t('Swipe to see all six')} →</p>
          <SixFeatures />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted">{t('All six come with Inner Circle, free for your first 7 days.')}</p>
            <Link href="/start/welcome" className={buttonClass('solid')}>{t('Start my 7-day free trial')}</Link>
          </div>
        </section>
        <Rule />

    </>
  );
}

export async function PeopleSection() {
  const { t } = await getI18n();
  return (
    <>
        {/* Your people */}
        <section id="community" className={`${wrap} scroll-mt-28 py-14`}>
          <div className="grid items-center gap-10 md:grid-cols-2">
            <div>
              <Eyebrow>{t('Your people')}</Eyebrow>
              <h2 className="mt-3 text-[32px] sm:text-[40px]">{t('Find your people, online and near you')}</h2>
              <p className="mt-4 text-muted">{t('Join the BAYSE community, find a Circle that trains at your times, and meet members outside class through Clubs run by members themselves.')}</p>
            </div>
            <div className="grid grid-cols-[1.5fr_1fr] gap-2">
              <img src={PHOTO.selfie} alt={t('BAYSE members laughing together after a class')} className="aspect-[4/3] h-full w-full object-cover" style={{ objectPosition: '50% 45%' }} />
              <img src={PHOTO.sign} alt={t('BAYSE members together in front of the BAYSE sign')} className="h-full w-full object-cover" style={{ objectPosition: '50% 35%' }} />
            </div>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {CLUBS.map((c, i) => (
              <div key={c.name} className="flex gap-4 border border-stone p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center border border-stone p-2">{CLUB_ICONS[i]}</span>
                <div><h3 className="text-lg">{c.name}</h3><p className="mt-1 text-[15px] text-muted">{t(c.body)}</p></div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{t('Adults only. Meet in public places. Members can report, block and control who can find them.')}</p>
        </section>

    </>
  );
}

export async function CodesSection() {
  const { t } = await getI18n();
  return (
    <>
        {/* BAYSE codes */}
        <section className={`${wrap} pb-6`}>
          <div className="border-2 border-white p-6 sm:p-10">
            <Eyebrow>{t('Have a BAYSE code?')}</Eyebrow>
            <h2 className="mt-3 max-w-[18ch] text-[30px] sm:text-[40px]">{t('Got a code from your studio or the BAYSE team?')}</h2>
            <p className="mt-4 max-w-[56ch] text-muted">{t('Choose any membership in the app and enter your code on the payment step. A free-membership code means you are not charged.')}</p>
            <Link href="/start/welcome" className={`${buttonClass('primary')} mt-6`}>{t('Build my plan')}</Link>
          </div>
        </section>

    </>
  );
}

export async function MembershipSection() {
  const { t, l } = await getI18n();
  return (
    <>
        {/* Membership */}
        <section id="membership" className={`${wrap} scroll-mt-28 py-14`}>
          <Eyebrow>{t('Membership')}</Eyebrow>
          <h2 className="mt-3 text-[32px] sm:text-[40px]">{t('Start with 7 days free')}</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 md:items-stretch">
            {TIERS.map((tier) => <PlanCard key={tier.key} t={tier} interval="year" />)}
          </div>
          <p className="mt-6 text-xs text-muted">{t('Pay annually, or every 28 days (13 payments a year). 7 days free first, cancel during the trial and you pay nothing. Qualifying £99 and £148 studio members get Foundation free.')} <Link href={l('/pricing')} className="underline">{t('Full pricing')}</Link></p>
        </section>

    </>
  );
}

// The one answer that quotes prices is written from the visitor's currency. In pounds it reads exactly as in FAQS.
const PAY_YEARLY = 'Can I pay once a year?';

export async function FaqSection({ limit }: { limit?: number }) {
  const { t, locale } = await getI18n();
  const currency = currencyForLocale(locale), P = STANDARD_MINOR[currency];
  const fmt = (minor: number) => money(minor, currency, locale);
  const answer = (f: { q: string; a: string }) => f.q !== PAY_YEARLY ? t(f.a)
    : t('Yes. Foundation is {foundation} a year and Inner Circle is {inner} a year, each paid in one go. Against 13 payments at the every-28-days rate that saves {savingFoundation} and {savingInner}.',
      { foundation: fmt(P.essential.year), inner: fmt(P.club.year), savingFoundation: fmt(annualSaving(P.essential['28_days'], P.essential.year)), savingInner: fmt(annualSaving(P.club['28_days'], P.club.year)) });
  return (
    <>
        {/* Questions */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-28 px-4 py-14 sm:px-6">
          <h2 className="text-[32px] sm:text-[40px]">{t('Questions')}</h2>
          <div className="mt-6 divide-y divide-stone border-y border-stone">
            {(limit ? FAQS.slice(0, limit) : FAQS).map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {t(f.q)}<span aria-hidden className="text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm text-muted">{answer(f)}</p>
              </details>
            ))}
          </div>
        </section>
    </>
  );
}

export async function TrialCta() {
  const { t } = await getI18n();
  return (
    <>
        <section className="px-4 pb-16 pt-6 text-center">
          <h2 className="text-[30px] sm:text-[40px]">{t('Your first class is a few minutes away')}</h2>
          <Link href="/start/welcome" className={`${buttonClass('primary')} mt-6`}>{t('Start your 7-day free trial')}</Link>
        </section>
    </>
  );
}
