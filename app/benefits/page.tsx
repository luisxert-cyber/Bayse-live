import Link from 'next/link';
import { SitePage } from '@/components/site/SitePage';
import { PageHero } from '@/components/site/PageHero';
import { wrap, PHOTO, TrialCta } from '@/components/site/sections';
import { LIVE_CLASSES_PLANNED } from '@/lib/site/offer';
import { RECIPES } from '@/lib/nourish/recipes';
import { getI18n } from '@/lib/i18n/server';
import { localise, tx } from '@/lib/i18n/translate';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Benefits'), description: t('What The BAYSE Club does for you: strength, posture, energy, food that fits, real instructors and people who keep you going.') };
}

const BENEFITS: { title: string; body: string; photo: string | null; link: [string, string] }[] = [
  { title: tx('A stronger core and better posture'), body: tx('Pilates works the deep muscles that hold you up. A few sessions a week, done well, and you stand taller, carry shopping easier and feel steadier on your feet.'), photo: PHOTO.core, link: ['/programmes', tx('See the programmes')] },
  { title: tx('You actually keep going'), body: tx('Your plan is built from your goals and the time you really have, and BAYSE Daily tells you the one thing to do today. Milestones and rewards make the streak worth protecting.'), photo: PHOTO.plank, link: ['/features', tx('How the plan works')] },
  { title: tx('Real instructors, not just videos'), body: tx('Up to {live} live classes a week, taught by the BAYSE studio team, who can watch your form and coach you as you move. Book a private 1-to-1 when you want more.'), photo: PHOTO.hero, link: ['/live-classes', tx('See the timetable')] },
  { title: tx('Food that fits your life'), body: tx('Simple recipes and a shopping list that builds itself, filtered for your allergies and the way you like to eat. No strict diets, ever.'), photo: null, link: ['/features#nourish', tx('About Nourish')] },
  { title: tx('People who notice when you show up'), body: tx('A community of women training at the same times as you. Small Circles, Clubs for padel and walks, and chat rooms for the things you love.'), photo: PHOTO.friends, link: ['/clubs', tx('Community and Clubs')] },
  { title: tx('Fits around everything else'), body: tx('10 to 45 minutes, at home or away, with just a mat. Every class shows easier and harder options, so it works whether you are brand new or years in.'), photo: PHOTO.selfie, link: ['/classes', tx('Browse classes')] },
];

const SAFE = ['A short health check before your first class', 'Gentle, Steady and Strong levels on everything', 'Options for pregnancy, postnatal and niggles', 'Instructors from our real studios'];

// Numbers and names that go into the wording above, in {curly brackets}.
const WORDS = { live: LIVE_CLASSES_PLANNED };

export default async function Benefits() {
  const { t, l } = await getI18n();
  // The lists above are written in English; this is where they are put into the visitor's language.
  const benefits = localise(BENEFITS, t, WORDS);
  return (
    <SitePage>
      <PageHero eyebrow={t('Why join')} title={t('Feel stronger, every week')} intro={t('The BAYSE Club is Pilates, nutrition and personal coaching for women, from the team behind the BAYSE studios. Here’s what it does for you.')} image={PHOTO.hero} />
      <section className={`${wrap} space-y-14 py-14`}>
        {benefits.map((b, i) => (
          <div key={b.title} className={`grid items-center gap-6 md:grid-cols-2 md:gap-12 ${i % 2 ? 'md:[&>*:first-child]:order-2' : ''}`}>
            {b.photo ? <img src={b.photo} alt="" className="aspect-[4/3] w-full border border-stone object-cover" loading="lazy" /> : (
              <div className="flex aspect-[4/3] w-full flex-col justify-center gap-2 border border-stone bg-surface p-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{t('In the app · Nourish')}</p>
                {RECIPES.slice(0, 5).map((r) => <div key={r.key} className="flex items-center justify-between border border-stone bg-bg px-3 py-2 text-sm"><span>{t(r.name)}</span><span className="text-xs text-muted">{r.minutes} min</span></div>)}
              </div>
            )}
            <div>
              <p className="text-sm font-bold text-muted">{String(i + 1).padStart(2, '0')}</p>
              <h2 className="mt-2 text-[30px] leading-[1.02] sm:text-[40px]">{b.title}</h2>
              <p className="mt-4 text-[17px] text-muted">{b.body}</p>
              <Link href={b.link[0]} className="mt-4 inline-block text-sm font-bold uppercase tracking-[0.06em] underline">{b.link[1]} ›</Link>
            </div>
          </div>
        ))}
      </section>
      <section className={`${wrap} pb-14`}>
        <div className="border-2 border-white p-6 sm:p-10">
          <p className="eyebrow">{t('Safe from day one')}</p>
          <h2 className="mt-3 text-[30px] sm:text-[40px]">{t('Looked after, even at home')}</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">{SAFE.map((s) => <li key={s} className="flex gap-3 text-[16px]"><span className="text-xl leading-none">✓</span>{s}</li>)}</ul>
        </div>
      </section>
      <TrialCta />
    </SitePage>
  );
}
