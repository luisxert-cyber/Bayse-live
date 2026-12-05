import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { loadDaily } from '@/lib/daily/data';
import { computeProgress } from '@/lib/daily/progress';
import { computeGame, POINTS, LEVELS } from '@/lib/daily/game';
import { Rings } from '@/components/member/Rings';
import { Notice } from '@/components/ui';
import { claimReward } from './actions';
import { hasEntitlement } from '@/lib/auth/access';
import { UpgradeGate } from '@/components/member/UpgradeGate';
import { Dial } from '@/components/member/Dial';
import { CheckinForm } from '@/components/member/CheckinForm';
import { recoveryScore, sleepScore, effortScore, zoneFor, ZONES, average, checkinStreak, type Checkin } from '@/lib/daily/readiness';
import { levelFor } from '@/lib/daily/game';
import { ukToday, shiftDay, dayLabel } from '@/lib/daily/day';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';
import { recentTraining } from '@/lib/daily/activity';
import { findAnyWorkout } from '@/lib/workouts/builder';
import { classWords } from '@/lib/workouts/wording';
import { buttonClass } from '@/components/ui/Button';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Your progress') };
}
export const dynamic = 'force-dynamic';


type Reward = { id: string; title: string; description: string; partner: string | null; min_classes: number; claimed: boolean; places_left: number; my_classes: number };

export default async function Progress({ searchParams }: { searchParams: Promise<{ e?: string; claimed?: string; checked?: string }> }) {
  const { t, locale } = await getI18n();
  const user = await requireUser('/you/progress');
  const sp = await searchParams;
  if (!(await hasEntitlement('progress'))) {
    return <UpgradeGate title={t('Progress')}>{t('Daily recovery, sleep and effort scores, your weekly rings, levels, the weekly league and rewards.')}</UpgradeGate>;
  }
  const now = new Date();
  const tag = HTML_LANG[locale];
  const supabase = await createClient();
  const today = ukToday();
  const [daily, { data }, { data: joined, error: liveError }, { data: checks, error: checkinsError }, { data: leagueRows }] = await Promise.all([
    loadDaily(user.id), supabase.rpc('my_rewards'), supabase.rpc('my_live_attendance'),
    supabase.from('daily_checkins').select('day, sleep_hours, sleep_quality, energy, soreness, stress, mood').eq('user_id', user.id).gte('day', shiftDay(today, -29)).order('day'),
    supabase.rpc('weekly_league'),
  ]);
  // The daily check-in stands in for a wearable: sleep and how the member feels become scores out of 100.
  const checkins = ((checks ?? []) as Checkin[]).map((c) => ({ ...c, sleep_hours: Number(c.sleep_hours) }));
  const todayCheck = checkins.find((c) => c.day === today) ?? null;
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const byDay = new Map(checkins.map((c) => [c.day, c]));
  const recovery = todayCheck ? recoveryScore(todayCheck) : null;
  const sleep = todayCheck ? sleepScore(todayCheck) : null;
  const league = (leagueRows ?? []) as { user_id: string; display_name: string; points: number; week_points: number; is_me: boolean }[];
  const live = ((joined ?? []) as { minutes: number; joined_at: string }[]).map((l) => ({ minutes: l.minutes, at: l.joined_at }));
  const activityAvailable = daily.completionsAvailable && !liveError;
  const p = computeProgress(daily.completions, now, t);
  const g = computeGame(daily.completions, live, daily.weeklyGoal, now);
  const weeklySessions = g.rings[0].value;
  const activity = recentTraining(daily.completions, live, now);
  const activityDate = new Intl.DateTimeFormat(tag, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' });
  const minutesThisWeek = g.rings.find((r) => r.key === 'minutes')?.value ?? 0;
  const effort = activityAvailable ? effortScore(minutesThisWeek, daily.weeklyGoal) : null;
  const zone = recovery === null ? null : ZONES[zoneFor(recovery)];
  const avgRecovery = average(week.flatMap((d) => (byDay.has(d) ? [recoveryScore(byDay.get(d)!)] : [])));
  const avgSleepHours = (() => { const h = week.flatMap((d) => (byDay.has(d) ? [byDay.get(d)!.sleep_hours] : [])); return h.length ? Math.round((h.reduce((a, b) => a + b, 0) / h.length) * 10) / 10 : null; })();
  const myPlace = league.findIndex((r) => r.is_me && r.week_points > 0);
  const rewards = (data ?? []) as Reward[];
  // Codes are only ever returned by the server, and only for rewards this member has claimed.
  const codes = new Map<string, { code: string | null; how: string | null }>();
  for (const r of rewards.filter((x) => x.claimed)) {
    const { data: c } = await supabase.rpc('claim_reward', { p_offer: r.id });
    const row = ((c ?? []) as { code: string | null; how_to_use: string | null }[])[0];
    codes.set(r.id, { code: row?.code ?? null, how: row?.how_to_use ?? null });
  }
  const max = Math.max(1, daily.weeklyGoal, ...p.perWeek);
  const earned = p.milestones.filter((m) => m.earned), next = p.milestones.filter((m) => !m.earned).slice(0, 3);
  return (
    <main className="page space-y-5">
      <div>
        <h1 className="text-[30px] leading-none">{t('Progress')}</h1>
        <p className="mt-2 text-muted">{t('How recovered you are, how you slept and how much you have moved. Consistency, not the scales.')}</p>
      </div>
      {sp.e && <Notice tone="error">{t(sp.e)}</Notice>}
      {sp.claimed && <Notice tone="success" title={t('Reward claimed')}>{t('Well earned. Your code and how to use it are below.')}</Notice>}

      {sp.checked && <Notice tone="success" title={t('Check-in saved')}>{!checkinsError && t('Your scores for today are below.')}</Notice>}

      {activityAvailable ? (
        <>
          <section aria-labelledby="weekly-training" className="border border-stone bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="weekly-training" className="text-sm font-bold tracking-wide">{t('This week’s rings')}</h2>
              <p className="text-sm font-semibold">{t('{done} of {goal} sessions', { done: weeklySessions, goal: g.rings[0].goal })}</p>
            </div>
            <div className="mt-3 flex items-center gap-5">
              <Rings rings={g.rings} />
              <ul className="min-w-0 flex-1 space-y-2 text-sm">
                {g.rings.map((r, i) => (
                  <li key={r.key} className="flex items-center gap-2">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ['#ffffff', '#b9b9b9', '#7d7d7d'][i] }} />
                    <span className="min-w-0"><span className="font-bold">{t(r.label)}</span> <span className="text-muted">{t('{value} of {goal}', { value: r.value, goal: r.goal })} {t(r.unit)}{r.value >= r.goal ? ' ✓' : ''}</span></span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-3 text-xs text-muted">{g.closed === 3 ? t('All three rings closed. Brilliant week.') : t('Finish sessions to fill Move and Minutes. Join a live class to close Live.')}</p>
            <p className="mt-1 text-xs text-muted">{t('Minutes use class durations. Opening a live class records a join.')}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone pt-3">
              <p className="text-sm font-semibold">{weeklySessions >= g.rings[0].goal ? t('Weekly goal reached') : t('{n} of 3 closed', { n: g.closed })}</p>
              <Link href="/train#library" className={`${buttonClass('secondary')} !px-3`}>{t('Browse classes')}</Link>
            </div>
          </section>

          <section aria-labelledby="recent-training" className="border border-stone p-4 sm:p-5">
            <h2 id="recent-training" className="text-sm font-bold tracking-wide">{t('Recent activity')}</h2>
            {activity.length ? (
              <ul className="mt-2 divide-y divide-stone">
                {activity.map((entry, index) => {
                  const workout = entry.kind === 'workout' ? findAnyWorkout(entry.key) : null;
                  const label = entry.kind === 'live' ? t('Joined live class') : entry.key.startsWith('video:') ? t('Filmed class') : t('Guided workout');
                  return (
                    <li key={`${entry.kind}-${entry.at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 last:pb-0">
                      <div>
                        <p className="text-sm font-semibold">{workout ? classWords(workout, t).name : label}</p>
                        {workout && <p className="text-xs text-muted">{label}</p>}
                      </div>
                      <time className="text-xs text-muted" dateTime={entry.at}>{activityDate.format(new Date(entry.at))}</time>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">{t('Finish your first class to start.')}</p>}
          </section>
        </>
      ) : <Notice tone="warning">{t('Your training activity couldn’t load. Try again shortly.')}</Notice>}

      {/* Today's scores, from the daily check-in and what the member has done in the app. */}
      <section className="border border-white p-4">
        <div className="flex items-center justify-between"><p className="eyebrow">{t('Today')}</p><p className="text-xs text-muted">{checkinStreak(checkins.map((c) => c.day), today) ? t('{n}-day check-in streak', { n: checkinStreak(checkins.map((c) => c.day), today) }) : dayLabel(today, tag)}</p></div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Dial value={recovery} label={t('Recovery')} caption={checkinsError ? undefined : zone ? t(zone.label) : t('Check in to see')} />
          <Dial value={sleep} label={t('Sleep')} caption={checkinsError ? undefined : todayCheck ? `${todayCheck.sleep_hours}h` : t('Check in to see')} />
          <Dial value={effort} label={t('Effort')} caption={activityAvailable ? t('{n} min this week', { n: minutesThisWeek }) : undefined} />
        </div>
        {checkinsError ? (
          <div className="mt-4"><Notice tone="warning">{t('Your check-ins couldn’t load. Please try again shortly.')}</Notice></div>
        ) : zone ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone pt-4">
            <p className="min-w-0 flex-1 text-sm"><span className="font-bold">{t(zone.label)}.</span> <span className="text-muted">{t(zone.advice)}</span></p>
            <Link href={zone.href} className="border border-ink px-4 py-2 text-xs font-bold uppercase hover:bg-ink hover:text-bg">{t(zone.cta)}</Link>
          </div>
        ) : <p className="mt-4 border-t border-stone pt-4 text-sm text-muted">{t('No watch needed. Answer six quick questions each morning and BAYSE works out your recovery and sleep scores, then suggests how hard to go today.')}</p>}
        {!checkinsError && <details className="mt-4 border-t border-stone pt-4" open={!todayCheck}>
          <summary className="cursor-pointer font-bold">{todayCheck ? t('Change today’s check-in') : t('Do today’s check-in (20 seconds)')}</summary>
          <div className="mt-4"><CheckinForm today={todayCheck} /></div>
        </details>}
      </section>

      {!checkinsError && <section className="border border-stone p-4">
        <div className="flex items-center justify-between"><p className="eyebrow">{t('Recovery, last 7 days')}</p><p className="text-xs text-muted">{avgRecovery === null ? t('No check-ins yet') : `${t('Average {n}', { n: avgRecovery })}${avgSleepHours === null ? '' : ` · ${t('{n}h sleep', { n: avgSleepHours })}`}`}</p></div>
        <div className="mt-4 flex h-28 items-end gap-2" role="img" aria-label={t('Recovery scores for the last 7 days: {scores}', { scores: week.map((d) => (byDay.has(d) ? recoveryScore(byDay.get(d)!) : '–')).join(', ') })}>
          {week.map((d) => {
            const score = byDay.has(d) ? recoveryScore(byDay.get(d)!) : null;
            return (
              <div key={d} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-muted">{score ?? ''}</span>
                <div className={`w-full ${score === null ? 'border border-dashed border-stone' : d === today ? 'bg-white' : 'bg-stone'}`} style={{ height: `${score === null ? 6 : Math.max(6, score)}%` }} />
                <span className="text-[10px] uppercase text-muted">{new Intl.DateTimeFormat(tag, { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${d}T00:00:00Z`))}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted">{t('Private to you: nobody at BAYSE and no other member can see your check-ins. A guide to how you feel, not a medical measure.')}</p>
      </section>}

      {activityAvailable && (
        <section className="border border-stone p-4">
          <div className="flex items-end justify-between gap-3">
            <div><p className="eyebrow">{t('Level {n}', { n: g.levelNumber })}</p><p className="text-2xl font-bold leading-tight">{g.level}</p></div>
            <div className="text-right"><p className="text-[32px] font-bold leading-none">{g.points}</p><p className="text-xs text-muted">{t('points · +{n} this week', { n: g.weekPoints })}</p></div>
          </div>
          {g.nextLevel && <>
            <div className="mt-3 h-1.5 bg-stone"><div className="h-full bg-white" style={{ width: `${Math.max(2, Math.min(100, g.nextLevel.progress * 100))}%` }} /></div>
            <p className="mt-2 text-xs text-muted">{t('{n} points to {level}', { n: g.nextLevel.pointsToGo, level: g.nextLevel.name })}</p>
          </>}
          <p className="mt-3 text-lg" aria-label={`${g.stars} stars`}>{g.stars > 0 ? '★'.repeat(Math.min(g.stars, 12)) : '☆'}{g.stars > 12 ? ` +${g.stars - 12}` : ''} <span className="text-xs text-muted">{g.stars} {g.stars === 1 ? 'star' : 'stars'} · one for every week you hit your goal</span></p>
          <p className="mt-2 text-xs text-muted">{t('{session} points for every session, {live} for every live class you join, and {bonus} bonus when you hit your weekly goal.', { session: POINTS.session, live: POINTS.live, bonus: POINTS.goalWeek })}</p>
        </section>
      )}

      <section id="league" className="scroll-mt-16 border border-stone p-4">
        <div className="flex items-center justify-between"><p className="eyebrow">{t('This week’s league')}</p><p className="text-xs text-muted">{t('Resets every Monday')}</p></div>
        <p className="mt-2 text-sm text-muted">{myPlace >= 0 ? t('You are number {place} of {total} this week.', { place: myPlace + 1, total: league.filter((r) => r.week_points > 0).length }) : t('Finish a session or join a live class this week to get on the board.')} {t('Points for showing up, never for weight or looks.')}</p>
        {league.filter((r) => r.week_points > 0).length ? (
          <ol className="mt-3 divide-y divide-stone border-y border-stone">
            {league.filter((r) => r.week_points > 0).slice(0, 10).map((r, i) => (
              <li key={r.user_id} className={`flex items-center gap-3 py-2 ${r.is_me ? 'font-bold' : ''}`}>
                <span className="w-6 shrink-0 text-center text-sm text-muted">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{r.is_me ? 'You' : r.display_name}<span className="ml-2 rounded-full border border-stone px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-muted">{levelFor(r.points).name}</span></span>
                <span className="shrink-0 text-sm">{t('{n} pts', { n: r.week_points })}</span>
              </li>
            ))}
          </ol>
        ) : <p className="mt-3 border border-dashed border-stone p-4 text-sm text-muted">{t('Nobody is on the board yet this week. Be the first.')}</p>}
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-bold">{t('All the levels')}</summary>
          <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {LEVELS.map((l, i) => <li key={l.name} className={`flex justify-between border px-3 py-1.5 ${i + 1 === g.levelNumber ? 'border-ink font-bold' : 'border-stone text-muted'}`}><span>{t('Level {n}', { n: i + 1 })} · {l.name}</span><span>{t('{n} pts', { n: l.at })}</span></li>)}
          </ol>
        </details>
        <p className="mt-3 text-xs text-muted">{t('Other members see your display name, level and points for the week.')} <Link href="/community/settings" className="underline">{t('Hide me from the league')}</Link></p>
      </section>

      {daily.completionsAvailable && (
        <>
          <h2 className="text-sm font-bold tracking-wide">{t('Completed workouts')}</h2>
          <div className="grid grid-cols-3 gap-px border border-stone bg-stone text-center">
            {[[p.classes, 'classes'], [`${p.hours}h`, 'trained'], [p.streak, 'week streak']].map(([n, l]) => (
              <div key={l as string} className="bg-bg px-2 py-4"><p className="text-[32px] font-bold leading-none">{n}</p><p className="mt-1 text-xs text-muted">{l}</p></div>
            ))}
          </div>

          <section className="border border-stone p-4">
            <div className="flex items-center justify-between"><p className="eyebrow">{t('Sessions per week')}</p><p className="text-xs text-muted">{t('Goal: {n}', { n: daily.weeklyGoal })}</p></div>
            <div className="mt-4 flex h-32 items-end gap-2" role="img" aria-label={t('Sessions in the last 8 weeks: {counts}', { counts: p.perWeek.join(', ') })}>
              {p.perWeek.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] text-muted">{n || ''}</span>
                  <div className={`w-full ${i === 7 ? 'bg-white' : 'bg-stone'}`} style={{ height: `${Math.max(3, (n / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <p className="mt-2 flex justify-between text-[10px] uppercase tracking-[0.1em] text-muted"><span>{t('8 weeks ago')}</span><span>{t('This week')}</span></p>
            <p className="mt-3 text-sm text-muted">{p.best === 1 ? t('Best streak: 1 week.') : t('Best streak: {n} weeks.', { n: p.best })} {p.daysSince === null ? t('Finish your first class to start.') : p.daysSince === 0 ? t('You moved today.') : p.daysSince === 1 ? t('Last session 1 day ago.') : t('Last session {n} days ago.', { n: p.daysSince })}</p>
          </section>

          <section className="space-y-2">
            <p className="eyebrow">{t('Milestones')}</p>
            <ul className="grid grid-cols-2 gap-2">
              {[...earned, ...next].map((m) => (
                <li key={m.key} className={`border p-3 ${m.earned ? 'border-white' : 'border-dashed border-stone text-muted'}`}>
                  <p className="font-bold">{m.earned ? '★ ' : ''}{m.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{m.detail}</p>
                </li>
              ))}
            </ul>
          </section>

        </>
      )}

      <section className="space-y-2">
        <p className="eyebrow">{t('BAYSE Rewards')}</p>
        {rewards.length ? (
          <ul className="space-y-2">
            {rewards.map((r) => {
              const ready = r.my_classes >= r.min_classes;
              return (
                <li key={r.id} className="border border-stone p-4">
                  <p className="font-bold">{r.title}{r.partner ? <span className="font-normal text-muted"> · {r.partner}</span> : null}</p>
                  <p className="mt-1 text-sm text-muted">{r.description}</p>
                  <div className="mt-3 h-1 bg-stone"><div className="h-full bg-white" style={{ width: `${Math.min(100, (r.my_classes / r.min_classes) * 100)}%` }} /></div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                    <span className="text-muted">{t('{done} of {goal} classes', { done: Math.min(r.my_classes, r.min_classes), goal: r.min_classes })}{r.places_left < 20 && !r.claimed ? ` · ${t('{n} left', { n: r.places_left })}` : ''}</span>
                    {r.claimed
                      ? <span className="text-xs font-bold uppercase">{t('Claimed')}</span>
                      : ready && r.places_left > 0
                        ? <form action={claimReward}><input type="hidden" name="offer_id" value={r.id} /><FormButton className="border border-ink px-3 py-1.5 text-xs font-bold uppercase hover:bg-ink hover:text-bg">{t('Claim')}</FormButton></form>
                        : <span className="text-xs text-muted">{r.places_left > 0 ? t('Keep going') : t('All claimed')}</span>}
                  </div>
                  {r.claimed && codes.get(r.id) && (
                    <div className="mt-3 border border-white p-3 text-sm">
                      {codes.get(r.id)!.code && <p>{t('Your code:')} <span className="font-mono font-bold">{codes.get(r.id)!.code}</span></p>}
                      {codes.get(r.id)!.how && <p className="mt-1 text-muted">{codes.get(r.id)!.how}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <p className="border border-dashed border-stone p-4 text-sm text-muted">{t('Rewards for consistency are on the way. Every class you finish already counts towards them.')}</p>}
      </section>
    </main>
  );
}
