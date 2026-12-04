import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { WORKOUTS, EXERCISES, AVAILABLE, workoutMinutes, type Style, type Workout } from '@/lib/workouts/catalog';
import { READY, READY_STYLE, STYLES } from '@/lib/workouts/builder';
import { MoveThumb } from '@/components/workout/MoveThumb';
import { createClient } from '@/lib/supabase/server';
import { VIDEO_STYLES, coverUrl } from '@/lib/video';
import { OPEN_STAGE_PROGRAMMES } from '@/lib/workouts/stages';
import { LIBRARY, ON_DEMAND_CLASSES } from '@/lib/site/offer';
import { getI18n } from '@/lib/i18n/server';
import { classWords } from '@/lib/workouts/wording';
import type { Translate } from '@/lib/i18n/translate';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Train') };
}

function Row({ w, t }: { w: Workout; t: Translate }) {
  const ex = EXERCISES[w.blocks[Math.min(2, w.blocks.length - 1)].ex];
  const words = classWords(w, t);
  return (
    <Link href={`/train/${w.key}`} className="flex items-center gap-4 rounded-card border border-stone bg-surface p-3 hover:border-ink">
      <div className="w-24 shrink-0 overflow-hidden rounded-xl bg-bg"><MoveThumb move={ex.move} t={0.7} className="block w-full" /></div>
      <div className="min-w-0">
        <p className="font-display text-lg font-extrabold uppercase leading-tight">{words.name}</p>
        <p className="text-sm text-muted">{t('{n} min', { n: workoutMinutes(w) })} · {t(w.level)}</p>
        <p className="mt-0.5 line-clamp-2 text-sm">{words.summary}</p>
      </div>
    </Link>
  );
}

export default async function Train() {
  const { t } = await getI18n();
  await requireUser('/train');
  const supabase = await createClient();
  const { data: videos } = await supabase.from('video_classes').select('slug, title, minutes, level, style, cover_path, free, instructors(display_name)').eq('status', 'published').neq('style', 'reformer').order('sort').order('published_at', { ascending: false });
  const count = Object.keys(AVAILABLE).length;
  const total = Object.keys(EXERCISES).length;
  // Filmed classes that are planned but not ready yet: shown as "Available soon" until a class with the same name is published.
  const have = new Set((videos ?? []).map((v) => String(v.title).toLowerCase()));
  const soon = LIBRARY.filter((c) => !have.has(c.name.toLowerCase()));
  return (
    <main className="page space-y-6">
      <div>
        <h1 className="text-[30px] leading-none">{t('Train')}</h1>
        <p className="mt-2 text-muted">{t('Guided timer classes with your BAYSE instructor. Press start, follow along, and each one counts towards your week.')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/train/build" className="flex items-center justify-between gap-4 rounded-card bg-ink p-5 text-bg">
          <span><span className="block font-display text-xl font-extrabold uppercase">{t('Build my workout')}</span><span className="text-sm opacity-80">{t('Your style, areas, time and kit.')}</span></span>
          <span aria-hidden className="text-2xl">›</span>
        </Link>
        <Link href="/train/reformer" className="flex items-center justify-between gap-4 rounded-card border border-ink p-5 sm:col-span-2">
          <span><span className="block font-display text-xl font-extrabold uppercase">{t('Have a bed at home?')}</span><span className="text-sm text-muted">{t('Reformer classes from the studio, with spring settings.')}</span></span>
          <span aria-hidden className="text-2xl">›</span>
        </Link>
        <Link href="/train/moves" className="flex items-center justify-between gap-4 rounded-card border border-ink p-5">
          <span><span className="block font-display text-xl font-extrabold uppercase">{t('Move library')}</span><span className="text-sm text-muted">{t('{ready} moves ready, {more} more available soon.', { ready: count, more: total - count })}</span></span>
          <span aria-hidden className="text-2xl">›</span>
        </Link>
      </div>
      <section>
        <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Programmes for your stage of life')}</h2>
        <p className="mb-2 text-sm text-muted">{t('Short classes put together for where you are, week by week.')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {OPEN_STAGE_PROGRAMMES.map((p) => (
            <Link key={p.key} href={`/train/programmes/${p.key}`} className="block border border-stone p-4 hover:border-ink" data-stage-programme>
              <p className="font-display text-lg font-extrabold uppercase leading-tight">{p.name}</p>
              <p className="text-sm text-muted">{t(p.tagline)}</p>
              <p className="mt-1 text-xs text-muted">{t('{n} weeks', { n: p.weeks })} · {t('{n} sessions a week', { n: p.perWeek })}</p>
            </Link>
          ))}
        </div>
      </section>
      {(videos ?? []).length > 0 && (
        <section>
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Filmed classes')}</h2>
          <p className="mb-2 text-sm text-muted">{t('Full classes with BAYSE instructors.')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(videos ?? []).map((v) => (
              <Link key={v.slug} href={`/train/video/${v.slug}`} className="group block border border-stone hover:border-ink" data-video-class>
                <div className="aspect-video bg-surface">{v.cover_path && <img src={coverUrl(v.cover_path)!} alt="" className="h-full w-full object-cover" />}</div>
                <div className="p-3">
                  <p className="font-display text-lg font-extrabold uppercase leading-tight">{v.title}</p>
                  <p className="text-sm text-muted">{t('{n} min', { n: v.minutes })} · {t(v.level ?? '')} · {t(VIDEO_STYLES[v.style] ?? '')}{(v.instructors as unknown as { display_name: string } | null)?.display_name ? ` · ${(v.instructors as unknown as { display_name: string }).display_name}` : ''}{v.free ? ` · ${t('free')}` : ''}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {soon.length > 0 && (
        <section data-classes-soon>
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Filmed classes · available soon')}</h2>
          <p className="mb-2 text-sm text-muted">{t('{n} on-demand classes are being filmed with BAYSE instructors. They appear here as each one is ready. These are among the first.', { n: ON_DEMAND_CLASSES })}</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {soon.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border border-dashed border-stone p-3 text-muted">
                <span className="min-w-0"><span className="block font-semibold leading-tight">{c.name}</span><span className="block text-xs">{t('{n} min', { n: c.minutes })} · {t(c.focus)} · {t(c.kit)}</span></span>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.1em]">{t('Available soon')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(Object.keys(STYLES) as Style[]).map((st) => (
        <section key={st}>
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{STYLES[st].label}</h2>
          <p className="mb-2 text-sm text-muted">{STYLES[st].blurb}</p>
          <div className="grid gap-2">{READY.filter((w) => READY_STYLE[w.key] === st).map((w) => <Row key={w.key} w={w} t={t} />)}</div>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{t('Quick sessions')}</h2>
        <div className="grid gap-2">{WORKOUTS.map((w) => <Row key={w.key} w={w} t={t} />)}</div>
      </section>
    </main>
  );
}
