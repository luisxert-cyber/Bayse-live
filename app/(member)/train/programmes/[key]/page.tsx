import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { hasEntitlement } from '@/lib/auth/access';
import { createClient } from '@/lib/supabase/server';
import { workoutMinutes } from '@/lib/workouts/catalog';
import { findStageProgramme, stageSchedule } from '@/lib/workouts/stages';
import { UpgradeGate } from '@/components/member/UpgradeGate';
import { getI18n } from '@/lib/i18n/server';
import { localProgramme } from '@/lib/workouts/wording';
import { buttonClass, Notice } from '@/components/ui';

export const dynamic = 'force-dynamic';

// A stage-of-life programme: what it is for, the note to read first, and every session week by week.
export default async function StageProgrammePage({ params }: { params: Promise<{ key: string }> }) {
  const { t } = await getI18n();
  const { key } = await params;
  const found = findStageProgramme(key);
  if (!found) notFound();
  const p = localProgramme(found, t);
  const user = await requireUser(`/train/programmes/${key}`);
  if (!(await hasEntitlement('programmes'))) {
    return <UpgradeGate title={p.name}>{p.tagline}. {p.about}</UpgradeGate>;
  }
  const supabase = await createClient();
  const plan = stageSchedule(p, t);
  const { data: rows, error } = await supabase.from('workout_completions').select('workout_key').eq('user_id', user.id).in('workout_key', plan.flatMap((wk) => wk.sessions.map((c) => c.key)));
  // Each week has its own version of each class, so a session is done once that week's class has been finished.
  const finished = new Set((rows ?? []).map((r) => r.workout_key as string));
  const schedule = plan.map((wk) => ({ ...wk, sessions: wk.sessions.map((c) => ({ c, done: finished.has(c.key) })) }));
  const total = schedule.reduce((n, wk) => n + wk.sessions.length, 0);
  const done = finished.size;
  const current = error ? undefined : schedule.find((wk) => wk.sessions.some((s) => !s.done));
  const next = current?.sessions.find((s) => !s.done);
  const progress = t('{done} of {total} sessions done', { done, total });
  return (
    <main className="page space-y-5">
      <Link href="/train#programmes" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"><span aria-hidden>←</span> {t('Programmes')}</Link>
      <div>
        <p className="eyebrow">{t('{n} weeks', { n: p.weeks })} · {t('{n} sessions a week', { n: p.perWeek })}</p>
        <h1 className="mt-2 text-[30px] leading-none">{p.name}</h1>
        <p className="mt-2 text-muted">{p.tagline}. {p.about}</p>
      </div>
      <p className="border-l-2 border-ink pl-3 text-sm"><span className="font-bold">{t('Read this first.')}</span> {p.note}</p>
      {(p.adapt || p.stop) && (
        <div className="grid gap-3 md:grid-cols-2">
          {p.adapt && (
            <div className="border border-stone p-4">
              <p className="eyebrow">{t('How to do these classes')}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.adapt.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
          {p.stop && (
            <div className="border border-ink p-4">
              <p className="eyebrow">{t('Stop and speak to your midwife or doctor if you notice')}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{p.stop.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      <div className="rounded-card border border-stone bg-surface p-4">
        {error ? <Notice tone="error">{t('Programme progress is unavailable. You can still open any session below.')}</Notice> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-bold">{progress}</span>{done === total && <span className="text-xs font-bold uppercase">{t('Programme complete')}</span>}</div>
            <div role="progressbar" aria-label={progress} aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone"><div className="h-full bg-ink" style={{ width: `${(done / total) * 100}%` }} /></div>
          </>
        )}
        <p className="mt-3 text-sm text-muted">{p.progress === 'steady' ? t('These classes stay the same each week on purpose: in pregnancy the aim is to keep moving comfortably, not to push harder.') : p.progress === 'gentle' ? t('Each week holds every move a little longer. Nothing new is added, so you always know what is coming.') : t('Each week builds on the last: the same moves, held a little longer, with an extra round as you get stronger.')}</p>
        {next && current && (
          <div className="mt-4">
            <p className="mb-1 text-sm text-muted">{t('Week {n}', { n: current.week })} · {t('{n} min', { n: workoutMinutes(next.c) })}</p>
            <Link href={`/train/${next.c.key}`} className={buttonClass('primary')}>{done ? t('Next session') : t('Start')}: {t(next.c.name)}</Link>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/train" className={buttonClass('secondary')}>{t('Browse classes')}</Link>
          <Link href={`/train/build?programme=${p.key}`} className={buttonClass('secondary')}>{t('Build my workout')}</Link>
        </div>
      </div>
      <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {schedule.map((wk) => (
          <li key={wk.week} className={`border p-4 ${current?.week === wk.week ? 'border-ink' : 'border-stone'}`} data-programme-week>
            <p className="flex items-baseline justify-between gap-2"><span className="font-bold uppercase tracking-[0.06em]">{t('Week {n}', { n: wk.week })}</span>{current?.week === wk.week && <span className="text-[10px] font-bold uppercase tracking-[0.1em]">{t('You are here')}</span>}</p>
            <p className="mt-0.5 text-sm font-semibold" data-week-label>{wk.label}</p>
            <p className="text-xs text-muted">{wk.detail}</p>
            <ul className="mt-2 divide-y divide-stone">
              {wk.sessions.map((s) => (
                <li key={s.c.key}>
                  <Link href={`/train/${s.c.key}`} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <span className="min-w-0"><span className={`block font-semibold leading-tight ${s.done ? 'text-muted line-through' : ''}`}>{t(s.c.name)}</span><span className="block text-xs text-muted">{t('{n} min', { n: workoutMinutes(s.c) })} · {t(s.c.focus)}</span></span>
                    <span aria-hidden className="shrink-0 text-sm">{s.done ? '✓' : '›'}</span>
                    {s.done && <span className="sr-only">{t('Completed')}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted">{t('BAYSE supports wellbeing and movement. It is not a medical or rehabilitation service. Stop if anything hurts, and speak to your doctor about anything that worries you.')}</p>
    </main>
  );
}
