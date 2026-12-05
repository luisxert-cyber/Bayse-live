import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { requireHealthCheck } from '@/lib/health/gate';
import { hasBuilder } from '@/lib/auth/access';
import { createClient } from '@/lib/supabase/server';
import { defaultsFromAnswers } from '@/lib/workouts/builder';
import { WorkoutBuilder } from '@/components/workout/WorkoutBuilder';
import { recordCustom } from '../actions';
import { getI18n } from '@/lib/i18n/server';
import { findStageProgramme } from '@/lib/workouts/stages';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Build my workout') };
}
export const dynamic = 'force-dynamic';

export default async function Build({ searchParams }: { searchParams: Promise<{ programme?: string }> }) {
  const { t } = await getI18n();
  const { programme } = await searchParams;
  const origin = typeof programme === 'string' ? findStageProgramme(programme) : undefined;
  const programmeHref = origin ? `/train/programmes/${origin.key}` : null;
  const returnTo = origin ? `/train/build?programme=${origin.key}` : '/train/build';
  const user = await requireUser(returnTo);
  await requireHealthCheck(returnTo);
  // The builder comes with every plan (Foundation included) and the free trial; everyone else sees how it works.
  if (!(await hasBuilder())) redirect('/try');
  const supabase = await createClient();
  const { data: a } = await supabase.from('onboarding_answers').select('goals, experience, session_length').eq('user_id', user.id).maybeSingle();
  const initial = defaultsFromAnswers(a?.goals as string[] | null, a?.experience as string | null, a?.session_length as string | null);
  return (
    <main className="page space-y-5">
      <Link href={programmeHref ?? '/train'} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink">
        {programmeHref ? <><span aria-hidden>←</span> {t('Back to programme')}</> : t('← Train')}
      </Link>
      <div>
        <h1 className="text-[30px] leading-none">{t('Build my workout')}</h1>
        <p className="mt-2 text-muted">{t('We have started from the goals you told us. Change anything and your workout updates straight away.')}</p>
      </div>
      <WorkoutBuilder initial={initial} exitHref={programmeHref ?? '/today'} exitLabel={programmeHref ? t('Back to programme') : undefined} onComplete={recordCustom} />
    </main>
  );
}
