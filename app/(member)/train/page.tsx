import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { WORKOUTS, EXERCISES, AVAILABLE, workoutMinutes, type Style } from '@/lib/workouts/catalog';
import { EQUIPMENT_LABELS, LEVEL_LABELS, READY, READY_LEVEL, READY_STYLE, STYLES } from '@/lib/workouts/builder';
import { previewPoster } from '@/lib/workouts/preview-clips';
import { createClient } from '@/lib/supabase/server';
import { VIDEO_STYLES, coverUrl } from '@/lib/video';
import { OPEN_STAGE_PROGRAMMES } from '@/lib/workouts/stages';
import { LIBRARY, ON_DEMAND_CLASSES } from '@/lib/site/offer';
import { getI18n } from '@/lib/i18n/server';
import { ClassFinder } from '@/components/workout/ClassFinder';
import type { ClassEntry } from '@/lib/workouts/class-finder';
import { buttonClass } from '@/components/ui';
import { classWords } from '@/lib/workouts/wording';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Train') };
}

const QUICK_STYLES: Record<string, Style> = { 'wake-up-6': 'flow', 'core-10': 'mat', 'glutes-12': 'mat', 'wind-down-8': 'flow' };

export default async function Train({ searchParams }: { searchParams: Promise<{ view?: string; duration?: string }> }) {
  const [{ t }, user, params] = await Promise.all([getI18n(), requireUser('/train'), searchParams]);
  const supabase = await createClient();
  const [{ data: videos }, { data: saved, error: savedError }, { data: canWatch }] = await Promise.all([
    supabase.from('video_classes').select('slug, title, minutes, level, style, equipment, description, cover_path, free, instructors(display_name)').eq('status', 'published').order('sort').order('published_at', { ascending: false }),
    supabase.from('member_saved_classes').select('class_key').eq('user_id', user.id),
    supabase.rpc('has_entitlement', { k: 'on_demand' }),
  ]);

  const filmed: ClassEntry[] = (videos ?? []).map((video) => {
    const equipment = video.equipment as string[];
    return {
      key: `video:${video.slug}`,
      title: video.title,
      minutes: video.minutes,
      level: t(video.level),
      style: t(VIDEO_STYLES[video.style] ?? video.style),
      equipment: video.style === 'reformer' && !equipment.includes('Reformer') ? ['Reformer', ...equipment] : equipment,
      instructor: (video.instructors as unknown as { display_name: string } | null)?.display_name,
      description: video.description ?? undefined,
      image: coverUrl(video.cover_path) ?? undefined,
      free: video.free,
    };
  });

  const guided: ClassEntry[] = [...WORKOUTS, ...READY].map((workout) => {
    const style = READY_STYLE[workout.key] ?? QUICK_STYLES[workout.key];
    const equipment = new Set(workout.blocks.flatMap(({ ex }) => {
      const prop = EXERCISES[ex]?.prop;
      return prop ? [EQUIPMENT_LABELS[prop]] : [];
    }));
    const level = READY_LEVEL[workout.key];
    const words = classWords(workout, t);
    const move = EXERCISES[workout.blocks[Math.min(2, workout.blocks.length - 1)].ex]?.move;
    return {
      key: `guided:${workout.key}`,
      title: words.name,
      minutes: workoutMinutes(workout),
      level: t(level ? LEVEL_LABELS[level] : workout.level),
      style: t(STYLES[style].label),
      equipment: [...equipment],
      description: words.summary,
      image: move ? previewPoster(move) ?? undefined : undefined,
      free: workout.free === true,
    };
  });
  const have = new Set(filmed.map((video) => video.title.toLowerCase()));
  const soon = LIBRARY.filter((entry) => !have.has(entry.name.toLowerCase()));
  const readyMoves = Object.keys(AVAILABLE).length;

  return (
    <main className="page space-y-6">
      <header className="space-y-3">
        <h1 className="text-[32px] leading-none sm:text-[48px]">{t('Train')}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="#programmes" className={`${buttonClass('secondary')} !px-4`}>{t('Programmes')}</Link>
          <Link href="/train/build" className={`${buttonClass('solid')} !px-4`}>{t('Build my workout')}</Link>
          <Link href="/train/reformer" className={`${buttonClass('secondary')} !px-4`}>{t('Reformer at home')}</Link>
        </div>
      </header>

      <ClassFinder
        key={`${params.view ?? ''}|${params.duration ?? ''}`}
        entries={canWatch ? [...filmed, ...guided] : [...filmed, ...guided].sort((a, b) => Number(b.free) - Number(a.free))}
        initialSaved={user.is_anonymous || savedError ? null : (saved ?? []).map((entry) => entry.class_key)}
        savedOnly={params.view === 'saved'}
        short={params.duration === 'short'}
        canWatch={canWatch === true}
      />

      <section id="programmes" aria-labelledby="programmes-title" className="scroll-mt-24">
        <h2 id="programmes-title" className="text-[24px]">{t('Programmes for your stage of life')}</h2>
        <p className="mb-3 mt-2 text-sm text-muted">{t('Short classes put together for where you are, week by week.')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {OPEN_STAGE_PROGRAMMES.map((programme) => (
            <Link key={programme.key} href={`/train/programmes/${programme.key}`} className="block border border-stone bg-surface p-4 hover:border-ink" data-stage-programme>
              <p className="font-display text-lg font-extrabold uppercase leading-tight">{programme.name}</p>
              <p className="mt-1 text-sm text-muted">{t(programme.tagline)}</p>
              <p className="mt-1 text-xs text-muted">{t('{n} weeks', { n: programme.weeks })} · {t('{n} sessions a week', { n: programme.perWeek })}</p>
            </Link>
          ))}
        </div>
      </section>

      <Link href="/train/moves" className="flex items-center justify-between gap-4 border border-stone bg-surface p-5 hover:border-ink">
        <span><span className="block font-display text-lg font-extrabold uppercase">{t('Move library')}</span><span className="text-sm text-muted">{t('{ready} moves ready, {more} more available soon.', { ready: readyMoves, more: Object.keys(EXERCISES).length - readyMoves })}</span></span>
        <span aria-hidden className="text-lg">›</span>
      </Link>

      {soon.length > 0 && (
        <details data-classes-soon className="border border-stone p-4">
          <summary className="cursor-pointer font-bold">{t('Filmed classes · available soon')}</summary>
          <p className="mb-2 mt-3 text-sm text-muted">{t('{n} on-demand classes are being filmed with BAYSE instructors. They appear here as each one is ready. These are among the first.', { n: ON_DEMAND_CLASSES })}</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {soon.map((entry) => (
              <li key={entry.id} className="border border-dashed border-stone p-3 text-muted">
                <span className="block font-semibold leading-tight">{entry.name}</span>
                <span className="block text-xs">{t('{n} min', { n: entry.minutes })} · {t(entry.focus)} · {t(entry.kit)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}
