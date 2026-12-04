import { hasAccount } from '@/lib/auth/account';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';
import { buttonClass } from '@/components/ui';
import { getUser } from '@/lib/auth/session';
import { hasBuilder } from '@/lib/auth/access';
import { buildWorkout, STYLES, AREA_LABELS, EQUIPMENT_LABELS, LEVEL_LABELS } from '@/lib/workouts/builder';
import { EXERCISES, workoutMinutes } from '@/lib/workouts/catalog';
import { MoveThumb } from '@/components/workout/MoveThumb';
import { HeroInstructor } from '@/components/site/HeroInstructor';
import { getI18n } from '@/lib/i18n/server';
import { classWords } from '@/lib/workouts/wording';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Pilates workout builder'), description: t('Build a Pilates class for the time and kit you have in seconds. Choose your focus, level and length, and follow along with guided moves. Part of every BAYSE Club plan.') };
}
export const dynamic = 'force-dynamic';

// Showcase of the workout builder. Members and free-trial members go straight to the real builder;
// everyone else sees how it works and an example, then starts the free trial.
const EXAMPLE = buildWorkout({ areas: ['core', 'glutes'], minutes: 15, level: 2, avoid: [], seed: 3, style: 'mat', equipment: [] });

const Pill = ({ on, children }: { on?: boolean; children: React.ReactNode }) => (
  <span className={`inline-flex min-h-[34px] items-center border px-3 text-sm ${on ? 'border-white bg-white font-bold text-black' : 'border-stone text-muted'}`}>{children}</span>
);

export default async function Try() {
  const { t, l } = await getI18n();
  const steps = [
    [t('Pick a class style'), Object.values(STYLES).map((s) => t(s.label)).join(' · ')],
    [t('Choose what to work on'), Object.values(AREA_LABELS).map((area) => t(area)).join(' · ')],
    [t('Set your time and level'), t('5 to 30 minutes · Gentle, Steady or Strong')],
    [t('Tell us your kit and any niggles'), t('Just a mat, or {kit} · go easy on knees or wrists', { kit: Object.values(EQUIPMENT_LABELS).map((kit) => t(kit)).join(', ').toLowerCase() })],
    [t('Follow along'), t('Video demos, a countdown timer, rest breaks and voice cues. Shuffle for a fresh workout any time.')],
  ];
  const user = await getUser().catch(() => null);
  if (user && (await hasBuilder())) redirect('/train/build');
  return (
    <>
      <SiteHeader signedIn={hasAccount(user)} />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="eyebrow">{t('Included with every membership and the free trial')}</p>
            <h1 className="mt-3 text-[36px] leading-[1.02] sm:text-[52px]">{t('Build your own workout')}</h1>
            <p className="mt-4 max-w-[48ch] text-lg text-muted">{t('Tell BAYSE what you want to work on and how long you have. It builds a class for you in seconds, then guides you through it move by move.')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={l('/start/welcome')} className={buttonClass('primary')}>{t('Start your 7-day free trial')}</Link>
              {!hasAccount(user) && <Link href={l('/sign-in?next=/train/build')} className={buttonClass('secondary')}>{t('I have an account')}</Link>}
            </div>
            {hasAccount(user) && <p className="mt-3 text-sm text-muted">{t('Your account doesn’t have a membership yet. Start your free trial or add a BAYSE code to unlock the builder.')}</p>}
          </div>
          <HeroInstructor />
        </div>

        <section className="mt-14">
          <p className="eyebrow">{t('How it works')}</p>
          <ol className="mt-4 grid gap-px border border-stone bg-stone sm:grid-cols-5">
            {steps.map(([title, b], i) => (
              <li key={title} className="bg-bg p-4">
                <p className="font-display text-[34px] font-bold leading-none text-muted">{i + 1}</p>
                <p className="mt-3 font-bold">{title}</p>
                <p className="mt-1 text-sm text-muted">{b}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14 grid gap-8 md:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-5" aria-label={t('Example choices')}>
            <p className="eyebrow">{t('Example')}</p>
            <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">{t('Style')}</p><div className="flex flex-wrap gap-2">{Object.entries(STYLES).map(([k, s]) => <Pill key={k} on={k === 'mat'}>{t(s.label)}</Pill>)}</div></div>
            <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">{t('Work on')}</p><div className="flex flex-wrap gap-2">{Object.entries(AREA_LABELS).map(([k, area]) => <Pill key={k} on={k === 'core' || k === 'glutes'}>{t(area)}</Pill>)}</div></div>
            <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">{t('Time')}</p><div className="flex flex-wrap gap-2">{[5, 10, 15, 20, 30].map((m) => <Pill key={m} on={m === 15}>{m} min</Pill>)}</div></div>
            <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.08em]">{t('Feel')}</p><div className="flex flex-wrap gap-2">{Object.values(LEVEL_LABELS).map((feel) => <Pill key={feel} on={feel === 'Steady'}>{t(feel)}</Pill>)}</div></div>
          </div>
          <div className="border border-stone p-4 sm:p-5">
            <p className="eyebrow">{t('Your workout')}</p>
            <p className="mt-1 text-2xl font-bold uppercase">{classWords(EXAMPLE, t).name}</p>
            <p className="text-sm text-muted">{workoutMinutes(EXAMPLE)} min · {t('{n} moves', { n: EXAMPLE.blocks.length })} · {t('Steady')}</p>
            <ol className="mt-4 grid gap-2 sm:grid-cols-2">
              {EXAMPLE.blocks.slice(0, 8).map((b, i) => {
                const e = EXERCISES[b.ex];
                return (
                  <li key={i} className="flex items-center gap-3 border border-stone p-2">
                    <div className="w-20 shrink-0 overflow-hidden"><MoveThumb move={e.move} className="block w-full" /></div>
                    <div className="min-w-0"><p className="text-sm font-semibold">{i + 1}. {t(e.name)}</p><p className="text-xs text-muted">{t('{n} sec', { n: b.seconds })}</p></div>
                  </li>
                );
              })}
            </ol>
            {EXAMPLE.blocks.length > 8 && <p className="mt-2 text-sm text-muted">{t('+ {n} more moves', { n: EXAMPLE.blocks.length - 8 })}</p>}
            <div className="mt-4 border border-dashed border-stone p-4 text-center">
              <p className="font-bold">{t('Build and play your own with the free trial')}</p>
              <Link href={l('/start/welcome')} className={`${buttonClass('solid')} mt-3`}>{t('Start your 7-day free trial')}</Link>
            </div>
          </div>
        </section>

        <p className="mt-10 text-center text-sm text-muted">{t('Want a taste first?')} <Link href={l('/#play-wake-up-6')} className="font-semibold text-ink underline">{t('Play today’s free class')}</Link></p>
      </main>
      <SiteFooter />
    </>
  );
}
