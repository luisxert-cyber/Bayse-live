import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { hasOnDemand, hasEntitlement } from '@/lib/auth/access';
import { isStageWorkout } from '@/lib/workouts/stages';
import { requireUser } from '@/lib/auth/session';
import { requireHealthCheck } from '@/lib/health/gate';
import { workoutMinutes } from '@/lib/workouts/catalog';
import { findAnyWorkout } from '@/lib/workouts/builder';
import { WorkoutPlayer } from '@/components/workout/WorkoutPlayer';
import { recordCompletion } from '../actions';
import { getI18n } from '@/lib/i18n/server';
import { localClass } from '@/lib/workouts/wording';

export default async function WorkoutPage({ params }: { params: Promise<{ key: string }> }) {
  const { t } = await getI18n();
  const { key } = await params;
  const found = findAnyWorkout(key);
  if (!found) notFound();
  // The class in the member's language: its name, summary and any cues of its own.
  const w = localClass(found, t);
  await requireUser(`/train/${key}`);
  await requireHealthCheck(`/train/${key}`);
  // Only the free class plays without a membership or free trial.
  if (!w.free && !(await hasOnDemand())) redirect('/you/membership');
  // Stage-of-life programme classes are part of the personal plan, which not every plan includes.
  if (isStageWorkout(key) && !(await hasEntitlement('programmes'))) redirect('/you/membership');
  return (
    <main className="page space-y-4">
      <Link href="/train" className="text-sm text-muted hover:text-ink">{t('← Train')}</Link>
      <div>
        <h1 className="text-[28px] leading-none">{w.name}</h1>
        <p className="mt-2 text-muted">{t('{n} min', { n: workoutMinutes(w) })} · {t(w.focus)} · {t('{n} moves', { n: w.blocks.length })}</p>
      </div>
      <WorkoutPlayer workout={w} exitHref="/today" onComplete={recordCompletion.bind(null, w.key)} />
    </main>
  );
}
