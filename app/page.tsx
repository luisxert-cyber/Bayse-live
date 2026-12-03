import type { Metadata } from 'next';
import { organisationJsonLd, jsonLd } from '@/lib/site/seo';
import { hasAccount } from '@/lib/auth/account';
import Link from 'next/link';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { buttonClass } from '@/components/ui';
import { getUser } from '@/lib/auth/session';
import { hasOnDemand } from '@/lib/auth/access';
import { LIVE_CLASSES_PLANNED, ON_DEMAND_CLASSES, BUILDER_MOVES } from '@/lib/site/offer';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { createClient } from '@/lib/supabase/server';
import { PhoneTour } from '@/components/site/PhoneTour';
import { FreeClassButton } from '@/components/site/FreeClassButton';
import { Icon } from '@/components/site/Graphics';
import { StudioFinder } from '@/components/site/StudioFinder';
import { ReviewsBadge } from '@/components/site/ReviewsBadge';
import { PricingChooser } from '@/components/site/PricingChooser';
import { AnywhereSection } from '@/components/site/Anywhere';
import { getI18n } from '@/lib/i18n/server';
import { PHOTO, wrap, Tick, ClassesSection, FeaturesSection, FaqSection, TrialCta } from '@/components/site/sections';

// Home: what The BAYSE Club is, then a taste of each part. Each part has its own page for the detail.

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { absolute: t('The BAYSE Club · Online Pilates, nutrition & personal coaching for women') } };
}

export default async function Home() {
  const user = await getUser().catch(() => null);
  const member = user ? await hasOnDemand() : false;
  const { t, l, locale } = await getI18n();
  // Pounds on the English site, euros in the other languages.
  const currency = currencyForLocale(locale);
  // The single-class line shows once those sales are switched on (Admin → Feature flags).
  let singleClass = false;
  try { singleClass = (await (await createClient()).rpc('single_class_on_sale')).data === true; } catch { /* left out if it cannot be checked */ }
  return (
    <>
      <SiteHeader signedIn={hasAccount(user)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(organisationJsonLd)} />
      <main>
        {/* Hero: what The BAYSE Club is, in one look */}
        <section className="relative overflow-hidden">
          <div className="relative h-[52vw] max-h-[420px] min-h-[240px] sm:absolute sm:inset-0 sm:h-auto sm:max-h-none">
            <img src={PHOTO.hero} alt={t('A BAYSE instructor coaching a bird dog in the studio')} className="h-full w-full object-cover" style={{ objectPosition: '60% 30%' }} />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent sm:bg-gradient-to-r sm:from-black sm:via-black/70 sm:to-black/0" />
          </div>
          <div className={`${wrap} relative flex flex-col pb-10 pt-2 sm:min-h-[640px] sm:justify-center sm:py-20`}>
            <p className="eyebrow !text-white/80">{t('The BAYSE Club · Pilates, nutrition & personal coaching for women')}</p>
            <h1 className="mt-4 max-w-[14ch] text-[42px] leading-[0.98] sm:text-[68px]">{t('Online Pilates and wellness, wherever you live')}</h1>
            <p className="mt-5 max-w-[40ch] text-[17px] text-white/85 sm:text-lg">{t('Your plan, your classes, your food and your people. All in one app, wherever you live in the UK.')}</p>
            <p className="mt-4 text-[15px] font-bold uppercase tracking-[0.04em]">{t('From {price} every 28 days', { price: money(STANDARD_MINOR[currency].essential['28_days'], currency, locale) })}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href="/start/welcome" className="inline-flex min-h-[52px] items-center justify-center bg-white px-7 text-[15px] font-bold uppercase tracking-[0.02em] text-black hover:opacity-90">{t('Start my 7-day free trial')}</Link>
              <FreeClassButton className="inline-flex min-h-[52px] items-center justify-center border border-white/70 px-7 text-[15px] font-bold uppercase tracking-[0.02em] hover:bg-white hover:text-black">▶ {t('Play a free class')}</FreeClassButton>
            </div>
            <p className="mt-4 text-sm text-white/70">{t('100% free for 7 days · Cancel any time · No reformer needed')}</p>
          </div>
        </section>

        {/* What you get, at a glance */}
        <section className={wrap}>
          <div className="grid grid-cols-2 gap-px border border-stone bg-stone lg:grid-cols-4">
          {[
            [Icon.live, t('Live coached classes'), t('Unlimited with Inner Circle: up to {n} a week, live with the BAYSE team', { n: LIVE_CLASSES_PLANNED }), '/live-classes'],
            [Icon.plan, t('Your personal plan'), t('4 to 12 weeks, built from your answers'), '/programmes'],
            [Icon.play, t('On-demand library'), t('{classes} classes and a workout builder with {moves} moves', { classes: ON_DEMAND_CLASSES, moves: BUILDER_MOVES }), '/classes'],
            [Icon.people, t('Community'), t('Optional: Circles, Clubs and members near you, in any town'), '/the-community'],
          ].map(([icon, title, d, href]) => (
            <Link key={href as string} href={l(href as string)} className="group bg-bg px-4 py-5 hover:bg-surface sm:px-6">
              <span className="block h-6 w-6">{icon}</span>
              <p className="mt-3 font-bold leading-tight">{title}</p>
              <p className="mt-1 text-sm text-muted">{d}</p>
              <p className="mt-2 text-xs font-bold uppercase tracking-[0.1em] group-hover:underline">{t('Find out more')} ›</p>
            </Link>
          ))}
          </div>
        </section>

        <ReviewsBadge />

        {/* Your programme. Your coach. Your people. + app tour */}
        <section className={`${wrap} py-10`}>
          <div className="grid items-center gap-10 border-2 border-white p-6 sm:p-10 md:grid-cols-[1.15fr_auto]">
            <div>
              <p className="eyebrow">{t('One membership')}</p>
              <h2 className="mt-3 text-[40px] leading-[1.0] sm:text-[56px]">{t('We take care of everything')}</h2>
              <ul className="mt-6 space-y-3 text-[17px]">
                {[t('A plan built around you'), t('Live and on-demand classes'), t('Recipes and shopping lists'), t('Progress, milestones and rewards'), t('Circles, Clubs and new friends')].map((line) => <li key={line} className="flex gap-3"><Tick />{line}</li>)}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/start/welcome" className={buttonClass('solid')}>{t('Start my 7-day free trial')}</Link>
                <Link href={l('/pricing')} className={buttonClass('primary')}>{t('See membership')}</Link>
              </div>
              <p className="mt-3 text-sm text-muted">{t('100% free for 7 days. Cancel any time.')}</p>
            </div>
            <div className="flex justify-center"><PhoneTour photos={{ hero: PHOTO.hero, a: PHOTO.core, b: PHOTO.plank, c: PHOTO.plank, group: PHOTO.friends }} /></div>
          </div>
        </section>

        <AnywhereSection photos={{ a: PHOTO.hero, b: PHOTO.core, c: PHOTO.plank }} />

        {/* Live classes: 17 now, growing to 27 */}
        <section className={`${wrap} pb-10`}>
          <Link href={l('/live-classes')} className="group grid items-center gap-4 border-2 border-white p-6 sm:grid-cols-[1fr_auto] sm:p-8" data-live-teaser>
            <div>
              <p className="eyebrow">{t('Live · 40 minutes · from anywhere')}</p>
              <p className="mt-2 text-[28px] font-bold uppercase leading-tight sm:text-[36px]">{t('Unlimited live classes: up to {n} a week', { n: LIVE_CLASSES_PLANNED })}</p>
              <p className="mt-3 max-w-[56ch] text-sm" data-live-offer>{t('Every live class is included with BAYSE Inner Circle, as many as you like.')}{singleClass ? ` ${t('Or book a single class for {price}, no membership needed.', { price: money(DROP_IN_MINOR[currency], currency, locale) })}` : ''}</p>
              <p className="mt-3 max-w-[56ch] text-sm text-muted">{t('Early mornings, lunchtimes, afternoons and evenings, with strength, mobility, 50+, prenatal and postnatal classes on the way. The timetable shows which are running now and which are launching soon.')}</p>
            </div>
            <span className="inline-flex min-h-[48px] items-center justify-center bg-white px-6 text-sm font-bold uppercase text-black group-hover:opacity-90">{t('See the timetable')}</span>
          </Link>
        </section>
        <ClassesSection member={member} />
        <FeaturesSection />
        <div id="membership" className="scroll-mt-28"><PricingChooser studio="summary" singleClass={singleClass} /></div>
        <FaqSection limit={4} />
        <p className="-mt-8 pb-6 text-center"><Link href={l('/faq')} className="text-sm underline">{t('All questions')}</Link></p>
        {/* Who it's for */}
        <section className={`${wrap} py-12`}>
          <div className="grid gap-6 border border-stone p-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="eyebrow">{t('Who it’s for')}</p>
              <h2 className="mt-2 text-[28px] sm:text-[36px]">{t('Every woman is welcome here')}</h2>
              <p className="mt-3 max-w-[60ch] text-muted">{t('Beginners, new mums, midlife, later life, busy weeks and long breaks. Gentle where you need it, stronger when you’re ready.')}</p>
            </div>
            <Link href={l('/who-its-for')} className="inline-flex min-h-[48px] items-center justify-center border border-white px-6 text-sm font-bold uppercase hover:bg-white hover:text-black">{t('See who we help')}</Link>
          </div>
        </section>

        {/* Programmes for different stages of life: a reason to choose BAYSE from anywhere in the country */}
        <section className={`${wrap} pb-12`}>
          <p className="eyebrow">{t('Programmes for where you are')}</p>
          <h2 className="mt-2 text-[28px] sm:text-[36px]">{t('Built for your stage of life')}</h2>
          <ul className="mt-6 grid gap-px border border-stone bg-stone sm:grid-cols-2 lg:grid-cols-3">
            {/* Programme names are brand names and stay as they are in every language. */}
            {[['BAYSE Begin', t('Beginners and women coming back to movement.')], ['BAYSE Stronger Years', t('Women over 50: strength, balance and staying independent.')], ['BAYSE Midlife', t('Support through perimenopause and menopause.')], ['BAYSE At Home', t('Low-impact, adaptable sessions for your own space.')], ['BAYSE Personal', t('Private one-to-one Pilates and accountability.')], ['BAYSE Postnatal and Prenatal', t('Gentle sessions before and after having a baby.')]].map(([name, body]) => (
              <li key={name} className="bg-bg p-5"><p className="font-bold uppercase">{name}</p><p className="mt-1 text-sm text-muted">{body}</p></li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">{t('All open now. Postnatal and Prenatal are for after you have been cleared to exercise by your midwife or doctor.')} <Link href={l('/who-its-for')} className="underline">{t('More about each')}</Link></p>
        </section>

        <StudioFinder />
        <TrialCta />
      </main>
      <SiteFooter />
    </>
  );
}
