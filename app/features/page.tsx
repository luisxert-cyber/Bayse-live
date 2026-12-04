import Link from 'next/link';
import { SitePage } from '@/components/site/SitePage';
import { PageHero } from '@/components/site/PageHero';
import { SixFeatures } from '@/components/site/SixFeatures';
import { wrap, PHOTO, TrialCta } from '@/components/site/sections';
import { LIVE_CLASSES_PLANNED, PRIVATE_SESSION_PRICE, ON_DEMAND_CLASSES, BUILDER_MOVES } from '@/lib/site/offer';
import { getI18n } from '@/lib/i18n/server';
import { localise, tx } from '@/lib/i18n/translate';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Features'), description: t('Everything in The BAYSE Club app: your plan, BAYSE Daily, on-demand and live classes, the workout builder, 1-to-1s, Nourish, progress and community.') };
}

const GROUPS: { id: string; title: string; plan: string; items: [string, string][] }[] = [
  { id: 'train', title: tx('Train'), plan: tx('Every plan'), items: [
    [tx('BAYSE Daily'), tx('Open the app and see your next best move, picked for your plan, your week and how you are doing.')],
    [tx('On-demand and filmed classes'), tx('More than {classes} classes with BAYSE instructors, from 10 to 45 minutes.')],
    [tx('Workout builder'), tx('Choose a style, what to work on, your time and kit. It builds a class in seconds from more than {moves} moves, with video demos, rest timers and voice cues.')],
    [tx('Reformer at home'), tx('Have a bed at home? Studio reformer classes with spring settings for every section.')],
    [tx('Move library'), tx('Every move with a demo and coaching cues, so you know you are doing it right.')],
    [tx('Phone, tablet or laptop'), tx('Runs in your browser on any screen, with nothing to download.')],
  ] },
  { id: 'plan', title: tx('Your plan and programmes'), plan: tx('Inner Circle'), items: [
    [tx('Your personal plan'), tx('Built from three quick questions: 4 to 12 weeks, the right number of sessions, at your level.')],
    [tx('Programmes for your stage of life'), tx('BAYSE Begin, Stronger Years, Midlife, At Home, Postnatal and Prenatal: short guided classes, week by week.')],
  ] },
  { id: 'live', title: tx('Live and 1-to-1'), plan: tx('Inner Circle'), items: [
    [tx('Live classes'), tx('Unlimited with Inner Circle: up to {live} classes a week (see the timetable for what’s running now), 40 minutes each, with an instructor who can watch your form.')],
    [tx('Private 1-to-1s'), tx('40 minutes by live video with the instructor you choose. {privatePrice} each, booked on their own.')],
    [tx('Meet the instructors'), tx('Every instructor has a page with photos, what they specialise in and the times you can book them.')],
  ] },
  { id: 'nourish', title: tx('Nourish'), plan: tx('Inner Circle'), items: [
    [tx('Recipes'), tx('Simple, high-protein meals that suit busy weeks, filtered by allergies and the way you eat.')],
    [tx('Recipe videos'), tx('Every recipe has a short video so you can watch it being made.')],
    [tx('Your food plan'), tx('Tell us your goals and get a week of meals built around them, new every Monday.')],
    [tx('Food diary, your way'), tx('Optional. Keep a simple log, track protein, or track calories and macros. Or do not track at all.')],
    [tx('Shopping list'), tx('Add a recipe, or the whole week, and the ingredients go straight onto your list.')],
  ] },
  { id: 'progress', title: tx('Progress and rewards'), plan: tx('Inner Circle'), items: [
    [tx('Daily scores, no watch needed'), tx('A 20-second morning check-in gives you Recovery, Sleep and Effort scores out of 100, and a suggestion for how hard to go today.')],
    [tx('Weekly progress'), tx('See your sessions, minutes and streak, and how close you are to this week’s goal.')],
    [tx('Levels and the weekly league'), tx('Earn points for showing up and climb from Starter to BAYSE Legend. A friendly league resets every Monday.')],
    [tx('Milestones and rewards'), tx('Hit milestones and unlock member rewards from BAYSE and partners.')],
  ] },
  { id: 'community', title: tx('Community'), plan: tx('Every plan'), items: [
    [tx('The feed'), tx('Share wins and questions with women who get it, moderated by the BAYSE team.')],
    [tx('General Chat'), tx('One open chat room for every member. Say hello and chat in real time.')],
    [tx('Circles'), tx('Small groups of 10 to 20 who train at similar times and keep each other going.')],
    [tx('Clubs and meet-ups'), tx('Padel games, walks and socials organised by members, with places and waiting lists handled for you.')],
    [tx('Safety built in'), tx('Report and block, private profiles, adults only, and meet-ups at public places.')],
  ] },
];

// Numbers and names that go into the wording above, in {curly brackets}.
const WORDS = { classes: ON_DEMAND_CLASSES.replace('+', ''), moves: BUILDER_MOVES.replace('+', ''), live: LIVE_CLASSES_PLANNED, privatePrice: PRIVATE_SESSION_PRICE };

export default async function Features() {
  const { t, l } = await getI18n();
  // The lists above are written in English; this is where they are put into the visitor's language.
  const groups = localise(GROUPS, t, WORDS);
  return (
    <SitePage>
      <PageHero eyebrow={t('Features')} title={t('Everything, in one app')} intro={t('Your plan, your classes, your food and your people. Here’s everything inside The BAYSE Club.')} image={PHOTO.plank} />
      <section className={`${wrap} py-12`}>
        <h2 className="text-[30px] sm:text-[40px]">{t('Six things you’ll use every week')}</h2>
        <SixFeatures />
      </section>
      <nav aria-label={t('Feature groups')} className={`${wrap} flex flex-wrap gap-2 pb-6`}>
        {groups.map((g) => <a key={g.id} href={`#${g.id}`} className="border border-stone px-3 py-1.5 text-xs font-bold uppercase hover:border-white">{g.title}</a>)}
      </nav>
      {groups.map((g) => (
        <section key={g.id} id={g.id} className={`${wrap} scroll-mt-28 border-t border-stone py-10`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[28px] sm:text-[36px]">{g.title}</h2>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-muted">{g.plan}</p>
          </div>
          <dl className="mt-5 grid gap-px border border-stone bg-stone sm:grid-cols-2">
            {g.items.map(([title, d]) => <div key={title} className="bg-bg p-5"><dt className="font-bold">{title}</dt><dd className="mt-1 text-sm text-muted">{d}</dd></div>)}
          </dl>
        </section>
      ))}
      <p className="pb-6 text-center text-sm"><Link href={l('/pricing')} className="underline">{t('Compare what’s in each plan')}</Link></p>
      <TrialCta />
    </SitePage>
  );
}
