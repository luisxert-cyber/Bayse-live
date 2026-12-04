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
  const { data: rows } = await supabase.from('workout_completions').select('workout_key').eq('user_id', user.id).in('workout_key', plan.flatMap((wk) => wk.sessions.map((c) => c.key)));
  // Each week has its own version of each class, so a session is done once that week's class has been finished.
  const finished = new Set((rows ?? []).map((r) => r.workout_key as string));
  const schedule = plan.map((wk) => ({ ...wk, sessions: wk.sessions.map((c) => ({ c, done: finished.has(c.key) })) }));
  const total = p.weeks * p.perWeek, done = schedule.reduce((n, wk) => n + wk.sessions.filter((s) => s.done).length, 0);
  const current = schedule.find((wk) => wk.sessions.some((s) => !s.done));
  const next = schedule.flatMap((wk) => wk.sessions).find((s) => !s.done);
  return (
    <main className="page space-y-5">
      <Link href="/train" className="text-sm text-muted hover:text-ink">{t('← Train')}</Link>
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
      <div className="border border-stone p-4">
        <div className="flex items-center justify-between text-sm"><span className="font-bold">{t('{done} of {total} sessions done', { done, total })}</span>{done >= total && <span className="text-xs font-bold uppercase">{t('Programme complete')}</span>}</div>
        <div className="mt-2 h-1.5 bg-stone"><div className="h-full bg-white" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} /></div>
        <p className="mt-3 text-sm text-muted">{p.progress === 'steady' ? t('These classes stay the same each week on purpose: in pregnancy the aim is to keep moving comfortably, not to push harder.') : p.progress === 'gentle' ? t('Each week holds every move a little longer. Nothing new is added, so you always know what is coming.') : t('Each week builds on the last: the same moves, held a little longer, with an extra round as you get stronger.')}</p>
        {next && <Link href={`/train/${next.c.key}`} className="mt-4 inline-flex min-h-[44px] items-center bg-ink px-5 text-sm font-bold uppercase text-bg">{done ? t('Next session') : t('Start')}: {t(next.c.name)}{current ? ` · ${t('Week {n}', { n: current.week })}` : ''}</Link>}
      </div>
      <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {schedule.map((wk) => (
          <li key={wk.week} className={`border p-4 ${current?.week === wk.week ? 'border-ink' : 'border-stone'}`} data-programme-week>
            <p className="flex items-baseline justify-between gap-2"><span className="font-bold uppercase tracking-[0.06em]">{t('Week {n}', { n: wk.week })}</span>{current?.week === wk.week && <span className="text-[10px] font-bold uppercase tracking-[0.1em]">{t('You are here')}</span>}</p>
            <p className="mt-0.5 text-sm font-semibold" data-week-label>{wk.label}</p>
            <p className="text-xs text-muted">{wk.detail}</p>
            <ul className="mt-2 divide-y divide-stone">
              {wk.sessions.map((s, i) => (
                <li key={i}>
                  <Link href={`/train/${s.c.key}`} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0"><span className={`block font-semibold leading-tight ${s.done ? 'text-muted line-through' : ''}`}>{t(s.c.name)}</span><span className="block text-xs text-muted">{t('{n} min', { n: workoutMinutes(s.c) })} · {t(s.c.focus)}</span></span>
                    <span aria-hidden className="shrink-0 text-sm">{s.done ? '✓' : '›'}</span>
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
