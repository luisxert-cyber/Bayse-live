import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { loadMember, greeting, fmtDate } from '@/lib/data/member';
import { currentProgramme } from '@/lib/data/recommendation';
import { Card, Notice, buttonClass, Wordmark } from '@/components/ui';
import { createClient } from '@/lib/supabase/server';
import { hasEntitlement } from '@/lib/auth/access';
import { loadDaily } from '@/lib/daily/data';
import { nextBestAction } from '@/lib/daily/next';
import { InstallApp } from '@/components/member/InstallApp';
import { NextBooking } from '@/components/member/LiveCountdown';
import { EXERCISES } from '@/lib/workouts/catalog';
import { previewPoster } from '@/lib/workouts/preview-clips';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';
import { ukToday } from '@/lib/daily/day';
import { trainingWeek } from '@/lib/daily/week';
import { upcomingSlots } from '@/lib/daily/countdown';
import { getLiveSchedule } from '@/lib/live/schedule';
import { sessionId } from '@/lib/live/session';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Today') };
}
export const dynamic = 'force-dynamic';

type LiveAttendance = { joined_at: string; minutes: number };
type LivePurchase = { class_id: string; class_date: string; status: string };

export default async function Today({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [sp, user, { t, locale }] = await Promise.all([searchParams, requireUser('/today'), getI18n()]);
  const supabase = await createClient();
  const [m, plan, daily, hasPlan, canBuilder, canCommunity, { slots }, { data: attendance, error: attendanceError }, { data: purchases }] = await Promise.all([
    loadMember(user.id), currentProgramme(user.id), loadDaily(user.id), hasEntitlement('programmes'),
    hasEntitlement('workout_builder'), hasEntitlement('community'), getLiveSchedule(),
    supabase.rpc('my_live_attendance'), supabase.rpc('my_live_class_purchases'),
  ]);

  const now = new Date();
  const today = ukToday(now);
  const tag = HTML_LANG[locale];
  const programme = hasPlan ? plan : null;
  const name = m.profile?.first_name;
  const paidFor = new Set(((purchases ?? []) as LivePurchase[]).filter((entry) => entry.status === 'paid').map((entry) => sessionId(entry.class_id, entry.class_date)));
  const canLive = daily.canLive || m.roles.some((role) => ['admin', 'super_admin', 'virtual_assistant'].includes(role.role));
  const live = (attendance ?? []) as LiveAttendance[];
  const active = slots.filter((slot) => slot.state === 'upcoming' || slot.state === 'open');
  const bookings = upcomingSlots(active.filter((slot) => slot.mine && (canLive || paidFor.has(sessionId(slot.class_id, slot.class_date)))), now.getTime());
  const week = trainingWeek(now, daily.completions, live.map((entry) => ukToday(new Date(entry.joined_at))), bookings.map((slot) => slot.date));
  const historyAvailable = daily.completionsAvailable && !attendanceError;
  const bookedToday = bookings.some((slot) => slot.date === today);
  const next = nextBestAction({
    ...daily, now, canLive, canBuilder, canCommunity, historyAvailable, live: active,
    completions: [...daily.completions, ...live.map((entry) => ({ key: 'live', at: entry.joined_at, minutes: entry.minutes }))],
  }, t, locale);
  const move = next.workout?.blocks[2] ?? next.workout?.blocks[0];
  const cover = (move && previewPoster(EXERCISES[move.ex].move)) || '/images/studio-mat-core.webp';
  const date = new Intl.DateTimeFormat(tag, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Europe/London' }).format(now);
  const bookingCard = <NextBooking slots={bookings} serverNow={now.getTime()} />;
  const goalReached = week.sessions >= daily.weeklyGoal;
  const cta = next.kind === 'live' ? t('See class') : next.href === '/community' ? t('Community') : next.href === '/train' ? t('Browse classes') : next.href === '/train/build' ? t('Build my workout') : t('Start');

  return (
    <main className="page space-y-6">
      <header className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Wordmark className="h-5" />
          <Link href="/you" className="grid h-11 w-11 place-items-center rounded-full border border-stone bg-surface font-bold outline-offset-2 hover:border-ink" aria-label={t('Your profile')}>{(name ?? m.profile?.display_name ?? 'B').slice(0, 1).toUpperCase()}</Link>
        </div>
        <div>
          <p className="eyebrow"><time dateTime={today}>{date}</time></p>
          <h1 className="mt-2 text-[36px] leading-none sm:text-[52px]">{t(greeting(now))}{name ? <span className="text-muted">, {name}</span> : ''}</h1>
          {programme?.programmes && <p className="mt-2 text-sm text-muted">{t('Your programme:')} {programme.programmes.name} · {t('{n} weeks', { n: programme.weeks })} · {t('{n} a week', { n: programme.sessions_per_week })}</p>}
        </div>
        <nav aria-label={t('Today')} className="flex flex-wrap gap-2">
          <Link href="/nourish" className={`${buttonClass('secondary')} !px-3`}>{t('Nutrition')}</Link>
          <Link href="/you/progress" className={`${buttonClass('secondary')} !px-3`}>{t('Progress')}</Link>
          <Link href="/community" className={`${buttonClass('secondary')} !px-3`}>{t('Community')}</Link>
        </nav>
      </header>

      {sp.welcome && <Notice tone="success" title={t('Welcome to BAYSE')}>{t('Your plan is saved. This is your Today screen: your next session, your progress and your people, all in one place.')}</Notice>}
      {sp.denied && <Notice tone="warning">{t('That area is for BAYSE staff only.')}</Notice>}
      {!m.profile?.onboarding_completed_at && <Notice title={t('Finish setting up')}>{t('You have not finished building your plan.')} <Link href="/start/goals" className="underline">{t('Carry on')}</Link></Notice>}

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {bookedToday ? <div>{bookingCard}</div> : <section aria-labelledby="daily-pick" className="flex min-w-0 flex-col overflow-hidden border border-stone bg-surface">
          <div className="relative flex min-h-[220px] flex-1 items-end overflow-hidden bg-bg sm:min-h-[300px]">
            <img src={cover} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/5" />
            <div className="relative w-full p-5 text-white sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/85">BAYSE Daily</p>
              <h2 id="daily-pick" className="mt-2 break-words !text-white text-[28px] sm:text-[38px]">{next.title}</h2>
              {next.minutes > 0 && <p className="mt-2 text-sm text-white/90">{t('{n} min', { n: next.minutes })}{next.kind === 'live' ? ` · ${t('live')}` : ''}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <p className="min-w-[155px] flex-1 text-sm text-muted">{next.why}</p>
            <Link href={next.href} className={`${buttonClass('solid')} shrink-0 !px-4`}>{cta}</Link>
          </div>
        </section>}

        <div className="space-y-4">
          {!bookedToday && bookingCard}
          <section aria-labelledby="training-week" className="border border-stone bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="training-week" className="text-sm font-bold tracking-wide">{t('Your weekly progress')}</h2>
              {historyAvailable && <span className="text-sm font-semibold">{t('{done} of {goal} sessions', { done: week.sessions, goal: daily.weeklyGoal })}</span>}
            </div>
            {historyAvailable && <ol className="mt-4 grid grid-cols-7 gap-1">
              {week.days.map((day) => {
                const value = new Date(`${day.day}T12:00:00Z`);
                const full = new Intl.DateTimeFormat(tag, { weekday: 'long', timeZone: 'UTC' }).format(value);
                const short = new Intl.DateTimeFormat(tag, { weekday: 'narrow', timeZone: 'UTC' }).format(value);
                return (
                  <li key={day.day} aria-current={day.today ? 'date' : undefined} className="flex min-w-0 flex-col items-center gap-1.5">
                    <span className="sr-only">{full}{day.count ? ` · ${t('{n} sessions', { n: day.count })}` : ''}{day.booked ? ` · ${t('Booked')}` : ''}</span>
                    <span aria-hidden className={`text-xs ${day.today ? 'font-bold' : 'text-muted'}`}>{short}</span>
                    <span aria-hidden className={`grid h-8 w-8 max-w-full place-items-center rounded-full border text-xs font-bold ${day.count ? 'border-ink bg-ink text-bg' : day.booked ? 'border-dashed border-muted' : day.today ? 'border-ink' : 'border-stone'}`}>{day.count ? '✓' : day.booked ? '·' : ''}</span>
                  </li>
                );
              })}
            </ol>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 border-t border-stone pt-2">
              <p className="text-xs text-muted">{!historyAvailable ? t('Your training activity couldn’t load. Try again shortly.') : goalReached ? t('Weekly goal reached') : t('Live and on-demand sessions count.')}</p>
              <Link href="/you/progress" className="inline-flex min-h-tap items-center text-sm font-semibold underline underline-offset-4">{t('Your progress')}</Link>
            </div>
          </section>
          <nav aria-label={t('Find a class')} className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {[
              { href: '/train#library', label: t('Browse classes') },
              { href: '/train?duration=short#library', label: t('15 min or less') },
              { href: '/train?view=saved#library', label: t('Saved classes') },
              { href: '/train/reformer', label: t('Reformer at home') },
            ].map((item) => <Link key={item.href} href={item.href} className="flex min-h-[56px] items-center justify-between gap-2 border border-stone bg-surface px-3 text-sm font-semibold hover:border-ink sm:px-4">{item.label}<span aria-hidden className="text-muted">›</span></Link>)}
          </nav>
        </div>
      </div>


      {!hasPlan && m.profile?.onboarding_completed_at && <p className="text-sm text-muted">{t('Want a personal plan built around your goals, live classes, nutrition and progress?')} <Link href="/you/membership" className="underline">{t('They come with Inner Circle')}</Link>.</p>}
      {hasPlan && !programme?.programmes && (
        <Card>
          <p className="eyebrow">{t('Your plan')}</p>
          <p className="mt-1 text-sm text-muted">{t('A few quick questions and we will recommend a programme.')}</p>
          <Link href="/start/goals" className={`${buttonClass('primary')} mt-3`}>{t('Build my plan')}</Link>
        </Card>
      )}

      <Link href="/you/personalise" className="ink-panel flex items-center justify-between gap-4 p-5 hover:border-ink">
        <span><span className="block font-bold uppercase">{t('Make BAYSE yours')}</span><span className="mt-0.5 block text-sm text-muted">{t('Food, wellness and what you would enjoy with other members. All optional.')}</span></span>
        <span aria-hidden className="text-xl">›</span>
      </Link>

      <Card>
        <p className="eyebrow">{t('Membership')}</p>
        {m.subscription && ['trialing', 'active', 'past_due'].includes(m.subscription.status) ? (
          <>
            <p className="mt-2 font-medium">{m.subscription.plans?.name ?? t('BAYSE membership')}</p>
            <p className="text-sm text-muted">
              {m.subscription.status === 'trialing' && m.subscription.trial_end ? t('Free trial until {date}', { date: fmtDate(m.subscription.trial_end, tag) }) :
               m.subscription.status === 'past_due' ? t('Your last payment did not go through. Please update your card.') :
               m.subscription.cancel_at_period_end && m.subscription.current_period_end ? t('Ends on {date}', { date: fmtDate(m.subscription.current_period_end, tag) }) : t('Active')}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">{t('No membership yet.')} <Link href="/join" className="text-ink underline">{t('Choose one')}</Link></p>
        )}
      </Card>

      {m.roles.some((r) => r.role === 'admin' || r.role === 'super_admin') && (
        <Card>
          <p className="eyebrow">{t('BAYSE team')}</p>
          <Link href="/admin" className={`${buttonClass('secondary')} mt-3`}>Admin</Link>
        </Card>
      )}
      <InstallApp />
    </main>
  );
}
