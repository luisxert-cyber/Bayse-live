import Link from 'next/link';
import { SitePage } from '@/components/site/SitePage';
import { PageHero } from '@/components/site/PageHero';
import { wrap, PHOTO, TrialCta } from '@/components/site/sections';
import { OPENING_IN_STAGES } from '@/lib/site/offer';
import { getI18n } from '@/lib/i18n/server';
import { localise, tx } from '@/lib/i18n/translate';

// Who The BAYSE Club is for (owner brief, 19 Nov 2026): the women we can help and the six programmes.
// BAYSE supports wellbeing and movement. It is not a medical or rehabilitation service, and the page says so.

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Who it’s for'), description: t('The BAYSE Club is Pilates, strength, mobility, nutrition, coaching and community from home, for women at every age and stage: beginners, new mums, midlife, later life and everyone in between.') };
}

const WOMEN: { title: string; who: [string, string][] }[] = [
  { title: tx('At every stage of life'), who: [
    [tx('In your stronger years'), tx('Older women who want better strength, balance, mobility and confidence.')],
    [tx('After having a baby'), tx('Postnatal women returning to exercise, rebuilding core, pelvic floor and whole body gradually.')],
    [tx('Perimenopause and menopause'), tx('Strength training, movement, energy, confidence and lifestyle support through midlife.')],
  ] },
  { title: tx('Starting, or starting again'), who: [
    [tx('Complete beginners'), tx('Women who feel nervous or intimidated by gyms and studios.')],
    [tx('Back after a long break'), tx('Women returning to exercise after months or years away.')],
    [tx('Stiff or unsure'), tx('Women with stiffness or low confidence in movement who want gentle, progressive sessions.')],
    [tx('After injury or illness'), tx('Women recovering from an injury or illness, once cleared to exercise and with suitable adaptations.')],
  ] },
  { title: tx('When life is full'), who: [
    [tx('Busy mothers'), tx('Women managing childcare, work and family, who need sessions that fit the gaps.')],
    [tx('Too far from a studio'), tx('Women who can’t attend a studio because of location, transport, travel or time.')],
    [tx('Happier at home'), tx('Women who prefer exercising privately, in their own space.')],
    [tx('Reduced mobility'), tx('Women who need seated, standing or lower-impact options where appropriate.')],
  ] },
  { title: tx('Wanting more than a video'), who: [
    [tx('Someone in your corner'), tx('Accountability with plans, check-ins, progress tracking and encouragement.')],
    [tx('Food and habits too'), tx('Nutrition and healthy-habit support alongside exercise.')],
    [tx('Private support'), tx('One-to-one live video Pilates with an instructor who knows you.')],
    [tx('A welcoming community'), tx('Somewhere friendly, not a competitive fitness environment.')],
  ] },
];

const PROGRAMMES: { name: string; body: string; now: [string, string] | null }[] = [
  { name: tx('BAYSE Begin'), body: tx('For beginners and women returning to movement. Start from the very first breath.'), now: ['/start/welcome', tx('Open now: 4 weeks, 3 short classes a week')] },
  { name: tx('BAYSE Stronger Years'), body: tx('For women over 50: strength, balance and staying independent.'), now: ['/start/welcome', tx('Open now: 6 weeks, mostly standing')] },
  { name: tx('BAYSE Postnatal'), body: tx('A gradual return after pregnancy and childbirth, once you have been cleared to exercise.'), now: ['/start/welcome', tx('Open now: 6 weeks of very gentle sessions')] },
  { name: tx('BAYSE Midlife'), body: tx('Support through perimenopause and menopause.'), now: ['/start/welcome', tx('Open now: 6 weeks of strength, core and unwinding')] },
  { name: tx('BAYSE Prenatal'), body: tx('Gentle strength through pregnancy, with your midwife or doctor’s agreement.'), now: ['/start/welcome', tx('Open now: 6 weeks, standing and all-fours only')] },
  { name: tx('BAYSE At Home'), body: tx('Low-impact, adaptable sessions for your own space.'), now: ['/start/welcome', tx('Open now: 4 weeks, no equipment')] },
  { name: tx('BAYSE Personal'), body: tx('Private one-to-one Pilates, coaching and accountability.'), now: ['/instructors', tx('Meet the instructors')] },
];

export default async function WhoItsFor() {
  const { t, l } = await getI18n();
  // The lists above are written in English; this is where they are put into the visitor's language.
  const women = localise(WOMEN, t);
  const programmes = localise(PROGRAMMES, t);
  return (
    <SitePage>
      <PageHero eyebrow={t('Who it’s for')} title={t('Every woman is welcome here')} intro={t('Pilates, strength, mobility, nutrition, coaching and community, from home. Whatever your age, your starting point or how long it’s been.')} image={PHOTO.friends} />

      <section className={`${wrap} py-12`}>
        <p className="eyebrow">{t('Women we can help')}</p>
        <h2 className="mt-2 text-[30px] sm:text-[40px]">{t('You’ll find yourself here')}</h2>
        <div className="mt-8 space-y-10">
          {women.map((group) => (
            <div key={group.title}>
              <h3 className="text-xl font-bold uppercase">{group.title}</h3>
              <div className="mt-4 grid gap-px border border-stone bg-stone sm:grid-cols-2">
                {group.who.map(([title, body]) => (
                  <div key={title} className="bg-bg p-5" data-who-card>
                    <p className="font-bold">{title}</p>
                    <p className="mt-1 text-[15px] text-muted">{body}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="programmes" className={`${wrap} scroll-mt-28 pb-12`}>
        <p className="eyebrow">{t('Programmes')}</p>
        <h2 className="mt-2 text-[30px] sm:text-[40px]">{t('Six ways in')}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {programmes.map((p, i) => (
            <div key={p.name} className="flex flex-col gap-3 border border-stone p-6">
              <p className="text-sm font-bold text-muted">{String(i + 1).padStart(2, '0')}</p>
              <h3 className="text-2xl font-bold uppercase leading-tight">{p.name}</h3>
              <p className="flex-1 text-[15px] text-muted">{p.body}</p>
              {p.now
                ? <Link href={l(p.now[0])} className="text-sm font-bold uppercase tracking-[0.06em] underline">{p.now[1]} ›</Link>
                : <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{t(OPENING_IN_STAGES)}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className={`${wrap} pb-12`}>
        <div className="border border-stone p-6">
          <p className="eyebrow">{t('Looking after you')}</p>
          <h2 className="mt-2 text-2xl font-bold uppercase">{t('Movement and wellbeing, not medical care')}</h2>
          <p className="mt-3 max-w-[70ch] text-muted">{t('BAYSE supports your wellbeing and movement. It isn’t a medical or rehabilitation service. If you’re postnatal, recovering from an injury or illness, or living with significant pain or limited mobility, please get the all-clear from your doctor, physio or pelvic-health specialist first. Tell us in your health check and a suitably qualified instructor will adapt your sessions.')}</p>
        </div>
      </section>

      <TrialCta />
    </SitePage>
  );
}
