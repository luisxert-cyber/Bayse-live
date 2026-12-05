import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { checkDevice } from '@/lib/devices';
import { requireHealthCheck } from '@/lib/health/gate';
import { createClient } from '@/lib/supabase/server';
import { liveSessionPath, parseSessionId, roomPath, REFUSAL_TEXT, type JoinRefusal } from '@/lib/live/session';
import { LiveRoom } from '@/components/live/LiveRoom';
import { ClassComplete } from '@/components/live/ClassComplete';
import { photoUrl } from '@/lib/teach/format';
import { loadBilling } from '@/lib/billing/trial';
import { bookPath, innerCircleUpsell, type Upsell } from '@/lib/live/drop-in';
import { classSummary, type LiveAttendance } from '@/lib/live/extras';
import { POINTS, levelFor } from '@/lib/daily/game';
import { referralLink } from '@/lib/billing/referral-math';
import { siteOrigin } from '@/lib/supabase/link';
import { getI18n } from '@/lib/i18n/server';
import { DROP_IN_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { HTML_LANG } from '@/lib/i18n/config';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Live class'), robots: { index: false, follow: false } };
}
export const dynamic = 'force-dynamic';

type Slot = { class_id: string; class_date: string; starts_at: string; name: string; minutes: number; starts_ts: string; mine: boolean; state: 'upcoming' | 'open' | 'finished' | 'cancelled' };

/**
 * The live class room: the Zoom meeting, inside the Club. Members only.
 * This page sits outside the member layout on purpose. Zoom's Client View takes over the whole window and
 * brings its own styles, so it gets a page to itself and every way out is a full page load.
 * Nothing secret is rendered here: the join token is only handed out by /api/live/join when the member taps Join.
 */
export default async function Room({ params, searchParams }: { params: Promise<{ session: string }>; searchParams: Promise<{ done?: string }> }) {
  const { t, locale } = await getI18n();
  const { session: raw } = await params;
  const { done } = await searchParams;
  const path = `/live/room/${encodeURIComponent(raw)}`;
  const user = await requireUser(path);
  if (!hasAccount(user)) redirect('/start/account');
  if ((await checkDevice()) === 'limit') redirect('/devices');
  await requireHealthCheck(path);

  const session = parseSessionId(raw);
  const supabase = await createClient();
  const [{ data: schedule, error: scheduleError }, { data: entitled }, { data: roles }, { data: single }, { data: onSale }] = await Promise.all([
    session ? supabase.rpc('live_schedule', { p_days: 14 }) : Promise.resolve({ data: null, error: null }),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    supabase.from('user_roles').select('role'),
    // A single class paid for on its own: lets the buyer into this class on this date, and nothing else.
    session ? supabase.rpc('live_class_drop_in', { p_class: session.classId, p_date: session.date }) : Promise.resolve({ data: false }),
    supabase.rpc('single_class_on_sale'),
  ]);
  const slot = session ? ((schedule ?? []) as Slot[]).find((s) => s.class_id === session.classId && s.class_date === session.date) : undefined;
  const dropIn = single === true;
  const allowed = entitled === true || dropIn || (roles ?? []).some((r) => ['admin', 'super_admin', 'virtual_assistant'].includes(r.role as string));

  // After class (it has finished, or the member has just left one that had started): the finish screen, with a
  // rating and the next live class. Only for a member who was booked on it.
  if (session && slot && slot.mine && allowed && slot.state !== 'cancelled') {
    const started = Date.now() >= Date.parse(slot.starts_ts);
    if (slot.state === 'finished' || (done === '1' && started)) {
      const upcoming = ((schedule ?? []) as Slot[])
        .filter((s) => (s.state === 'upcoming' || s.state === 'open') && Date.parse(s.starts_ts) > Date.parse(slot.starts_ts))
        .sort((a, b) => Date.parse(a.starts_ts) - Date.parse(b.starts_ts))[0];
      // A single-class buyer is offered Inner Circle here: the free trial if they have never had a membership.
      let upsell: Upsell = null;
      if (dropIn && entitled !== true) {
        const billing = await loadBilling(supabase, user.id);
        upsell = innerCircleUpsell({ subscribed: billing.subscribed, hadMembership: billing.hadMembership, hasLiveAccess: false });
      }
      // What coming to this class earned, and the link a share goes out with. Each part is optional: the finish
      // screen still works if any of these cannot be read.
      const [{ data: attended }, { data: levels }, { data: code }, origin] = await Promise.all([
        supabase.rpc('my_live_attendance'),
        supabase.rpc('member_levels', { p_ids: [user.id] }),
        supabase.rpc('my_referral_code'),
        siteOrigin(),
      ]);
      const summary = classSummary((attended ?? []) as LiveAttendance[], session.date);
      const points = ((levels ?? []) as { user_id: string; points: number }[]).find((l) => l.user_id === user.id)?.points;
      const stats = { points: summary.joined ? POINTS.live : null, weekCount: summary.weekCount, total: summary.total, level: typeof points === 'number' ? levelFor(points) : null };
      const share = typeof code === 'string' && code ? { url: referralLink(origin, code), referral: true } : { url: origin, referral: false };
      const when = upcoming ? new Intl.DateTimeFormat(HTML_LANG[locale], { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: locale === 'en' }).format(new Date(upcoming.starts_ts)) : '';
      return (
        <ClassComplete
          session={`${session.classId}_${session.date}`}
          name={slot.name}
          next={upcoming ? { name: upcoming.name, when } : null}
          rejoinHref={slot.state === 'open' ? roomPath(session.classId, session.date) : null}
          upsell={upsell}
          stats={stats}
          share={share}
        />
      );
    }
  }

  // Work out up front whether this member can join, so the page can say why not without loading Zoom at all.
  // The server route checks every one of these again before it signs anything.
  const blocked: JoinRefusal | null = scheduleError ? 'unavailable'
    : !session || !slot ? 'bad_request'
    : !allowed ? 'not_entitled'
    : slot.state === 'cancelled' ? 'not_running'
    : slot.state === 'finished' ? 'finished'
    : !slot.mine ? 'not_booked'
    : slot.state !== 'open' ? 'not_open'
    : null;

  if (blocked || !session || !slot) {
    const reason = blocked ?? 'bad_request';
    const text = REFUSAL_TEXT[reason];
    const back = session && (reason === 'not_booked' || reason === 'not_open' || reason === 'unavailable')
      ? liveSessionPath(session.classId, session.date)
      : '/live#timetable';
    return (
      <main className="live-room flex min-h-dvh items-center justify-center p-5" data-live-room="blocked" data-reason={reason}>
        <div className="w-full max-w-md border border-stone bg-surface p-6 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{slot ? slot.name : t('Live class')}</p>
          <h1 className="mt-2 text-2xl leading-tight">{t(text.title)}</h1>
          <p className="mt-2 text-muted">{t(text.body)}</p>
          {/* A plain link: a full page load back into the member app. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href={reason === 'not_entitled' ? '/join?plan=club&billing=28_days' : back} className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center border-[1.5px] border-ink bg-ink px-6 text-[14px] font-bold uppercase text-bg">
            {reason === 'not_entitled' ? t('See Inner Circle') : reason === 'not_booked' ? t('Book on the Live tab') : t('← Live classes')}
          </a>
          {reason === 'not_entitled' && onSale === true && session && slot && slot.state !== 'finished' && slot.state !== 'cancelled' && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href={bookPath(`${session.classId}_${session.date}`)} className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center border-[1.5px] border-ink px-6 text-[14px] font-bold uppercase">{t('Book this live class · {price}', { price: money(DROP_IN_MINOR[currencyForLocale(locale)], currencyForLocale(locale), locale) })}</a>
          )}
        </div>
      </main>
    );
  }

  // Who is teaching, for the lobby. Only instructors with a public profile are shown to members.
  const { data: teaching } = await supabase.from('live_class_instructors').select('lead, instructors(display_name, photos)').eq('class_id', session.classId);
  type Teaching = { lead: boolean; instructors: { display_name: string; photos: string[] | null } | null };
  const lead = ((teaching ?? []) as unknown as Teaching[]).filter((t) => t.instructors).sort((a, b) => Number(b.lead) - Number(a.lead))[0]?.instructors ?? null;
  // The kind of class (Pilates, Strength, Prenatal…), for the light-hearted lines on the joining screen.
  const { data: kind } = await supabase.from('live_classes').select('class_type').eq('id', session.classId).maybeSingle();
  const classType = (kind as { class_type: string | null } | null)?.class_type ?? null;
  const instructor = lead ? { name: lead.display_name, photo: lead.photos?.[0] ? photoUrl(lead.photos[0]) : null } : null;

  return (
    <LiveRoom
      instructor={instructor}
      classType={classType}
      session={`${session.classId}_${session.date}`}
      classId={session.classId}
      classDate={session.date}
      name={slot.name}
      minutes={slot.minutes}
      startsAt={Date.parse(slot.starts_ts)}
      serverNow={Date.now()}
    />
  );
}
