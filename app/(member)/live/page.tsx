import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { requireHealthCheck } from '@/lib/health/gate';
import { createClient } from '@/lib/supabase/server';
import { Card, Notice, buttonClass } from '@/components/ui';
import { bookClass, cancelBooking, toggleInterest } from './actions';
import { liveSessionPath, parseSessionId, REFUSAL_TEXT, roomPath, sessionId } from '@/lib/live/session';
import { bookPath, innerCircleUpsell } from '@/lib/live/drop-in';
import { DROP_IN_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { HTML_LANG } from '@/lib/i18n/config';
import { clockTime } from '@/lib/daily/countdown';
import type { Translate } from '@/lib/i18n/translate';
import { loadBilling } from '@/lib/billing/trial';
import { InnerCirclePitch } from '@/components/live/InnerCirclePitch';
import { DAYS, equipmentText, type TimetableClass } from '@/lib/site/timetable';
import { getI18n } from '@/lib/i18n/server';
import { shiftDay, ukToday } from '@/lib/daily/day';
import { getLiveSchedule, type LiveScheduleSlot as Slot } from '@/lib/live/schedule';
import { CalendarLink } from '@/components/live/CalendarLink';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Live') };
}
export const dynamic = 'force-dynamic';

// A single class the member has paid for on its own (not through a membership).
type Paid = { purchase_id: string; class_id: string; class_date: string; name: string; minutes: number; starts_ts: string; status: string; amount_pence: number; finished: boolean };
function Hidden({ s }: { s: Slot }) {
  return <><input type="hidden" name="class_id" value={s.class_id} /><input type="hidden" name="class_date" value={s.class_date} /></>;
}

/** Opens the class inside the Club (the Zoom meeting, embedded). Only shown on a class the member has booked, once the room is open. */
function JoinLink({ s, t, size = '!min-h-[38px] !px-4 text-sm' }: { s: Slot; t: Translate; size?: string }) {
  // A plain link, so the room always starts from a full page load (Zoom takes over the whole window).
  return <a href={roomPath(s.class_id, s.class_date)} data-join-live className={`${buttonClass('solid')} ${size} whitespace-nowrap`}>{t('Join live class')}</a>;
}

/** "Book this live class · £9.99": the payment step for one place in this class. */
function BuyLink({ s, label, size = '!min-h-[38px] !px-4 text-sm' }: { s: Slot; label: string; size?: string }) {
  return <Link href={bookPath(sessionId(s.class_id, s.class_date))} data-book-single className={`${buttonClass('secondary')} ${size} w-full text-center sm:w-auto`}>{label}</Link>;
}

/**
 * The one button a class needs right now.
 * - Plan includes live classes (or BAYSE staff): book, join (booked, from 15 minutes before) or nothing once it has finished.
 * - No live classes in their plan: join if they have paid for this class on its own, otherwise the single-class button.
 */
function Action({ s, canJoin, paid, onSale, t, label, big = false }: { s: Slot; canJoin: boolean; paid: boolean; onSale: boolean; t: Translate; label: string; big?: boolean }) {
  const size = big ? '' : '!min-h-[38px] !px-4 text-sm';
  if (s.state === 'cancelled') return <span className="text-xs font-bold uppercase text-clay">{t('Cancelled')}</span>;
  if (s.state === 'finished') return <span className="text-xs text-muted">{t('Finished')}</span>;
  if (!canJoin && !paid) return onSale ? <BuyLink s={s} label={label} size={size} /> : <span className="text-xs text-muted">{t('Inner Circle')}</span>;
  if (s.state === 'open' && s.mine) return <JoinLink s={s} t={t} size={size} />;
  if (s.state === 'open') return <form action={bookClass}><Hidden s={s} /><FormButton className={`${buttonClass('solid')} ${size} whitespace-nowrap`}>{t('Book to join')}</FormButton></form>;
  if (s.mine) return <span className={`inline-flex items-center border border-ink px-3 text-xs font-bold uppercase ${big ? 'min-h-[44px]' : 'min-h-[38px]'}`}>{t('✓ Booked')}</span>;
  return <form action={bookClass}><Hidden s={s} /><FormButton className={`${buttonClass('secondary')} ${size}`}>{t('Book')}</FormButton></form>;
}

export default async function Live({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; session?: string }> }) {
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const selected = parseSessionId(sp.session);
  const path = selected ? liveSessionPath(selected.classId, selected.date) : '/live';
  const user = await requireUser(path);
  await requireHealthCheck(path);
  const tag = HTML_LANG[locale];
  const at = (time: string) => clockTime(time, locale);
  const today = ukToday();
  const tomorrow = shiftDay(today, 1);
  const dayLabel = (iso: string) => (iso === today ? t('Today') : iso === tomorrow ? t('Tomorrow') : new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const going = (n: number, mine: boolean) => (n === 0 ? t('Be the first to book') : mine ? (n === 1 ? t('You are booked') : t('You + {n} booked', { n: n - 1 })) : t('{n} booked', { n }));
  // A single class costs £9.99, or €11.99 for someone using the Club in a euro language.
  const cur = currencyForLocale(locale);
  const classPrice = money(DROP_IN_MINOR[cur], cur, locale);
  const buyLabel = t('Book this live class · {price}', { price: classPrice });
  const supabase = await createClient();
  const [{ slots, error: scheduleError }, { data: entitled }, { data: roles }, { data: timetable }, { data: interest }, { data: bought }, billing, { data: single }] = await Promise.all([
    getLiveSchedule(),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    supabase.from('user_roles').select('role'),
    supabase.rpc('public_timetable'),
    supabase.from('live_class_interest').select('class_id'),
    supabase.rpc('my_live_class_purchases'),
    loadBilling(supabase, user.id),
    supabase.rpc('single_class_on_sale'),
  ]);
  const onSale = single === true;
  const all = (timetable ?? []) as TimetableClass[];
  const info = new Map(all.map((c) => [c.id, c]));
  const soon = all.filter((c) => c.status === 'coming_soon');
  const wanted = new Set((interest ?? []).map((i) => i.class_id as string));
  const canJoin = entitled === true || (roles ?? []).some((r) => ['admin', 'super_admin', 'virtual_assistant'].includes(r.role as string));
  const upcoming = slots.filter((slot) => slot.state === 'upcoming' || slot.state === 'open');
  const days = [...new Set(upcoming.map((slot) => slot.class_date))];
  const next = upcoming[0];
  // Single classes paid for on their own: these can be joined without a membership, for that class only.
  const purchases = (bought ?? []) as Paid[];
  const paidFor = new Set(purchases.filter((p) => p.status === 'paid').map((p) => sessionId(p.class_id, p.class_date)));
  const isPaid = (s: Slot) => paidFor.has(sessionId(s.class_id, s.class_date));
  // Someone without live classes in their plan only has the bookings they paid for.
  const mine = slots.filter((s) => s.mine && s.state !== 'finished' && (canJoin || isPaid(s)));
  const past = purchases.filter((p) => p.finished || p.status !== 'paid').slice(0, 5);
  const upsell = innerCircleUpsell({ subscribed: billing.subscribed, hadMembership: billing.hadMembership, hasLiveAccess: canJoin });
  const focused = !scheduleError && selected ? slots.find((s) => s.class_id === selected.classId && s.class_date === selected.date) : undefined;
  const focusedBooked = !!focused && focused.mine && (canJoin || isPaid(focused)) && (focused.state === 'upcoming' || focused.state === 'open');

  return (
    <main className="page space-y-6">
      <div>
        <h1 className="text-[38px] leading-none sm:text-[52px]">{t('Live')}</h1>
        <p className="mt-2 text-muted">{t('Live classes, UK time. Book your place, then join here in the Club from 15 minutes before the start.')}</p>
        <nav aria-label={t('Live')} className="mt-3 flex flex-wrap gap-2">
          <a href="#bookings" className={buttonClass('secondary')}>{t('My bookings')}</a>
          <a href="#timetable" className={buttonClass('secondary')}>{t('Live timetable')}</a>
        </nav>
      </div>

      {sp.e && <Notice tone="error">{t(sp.e)}</Notice>}
      {sp.ok === 'left' && <Notice tone="success" title={t('You have left the class')}>{t('Well done for showing up. You can rejoin from My bookings until the class ends.')}</Notice>}
      {sp.ok === 'cancelled' && <Notice tone="success">{t('Booking cancelled.')}</Notice>}
      {sp.ok === 'notify' && <Notice tone="success" title={t('We’ll let you know')}>{t('You’ll get a notice in the app when that class launches. You can change your mind any time.')}</Notice>}
      {sp.ok === 'unnotify' && <Notice tone="success">{t('Removed. We won’t notify you about that class.')}</Notice>}

      {focused ? (
        <section aria-labelledby="selected-live-class" className="rounded-card border border-ink bg-surface p-4 sm:p-5">
          {focusedBooked && <p className="eyebrow">{t('You are booked')}</p>}
          <h2 id="selected-live-class" className="text-xl">{focused.name}</h2>
          <p className="mt-1 text-sm text-muted">{shortDay(focused.class_date)} · {at(focused.starts_at)} · {t('UK time')} · {t('{n} min', { n: focused.minutes })}</p>
          {focusedBooked && focused.state === 'upcoming' && <p className="mt-2 text-sm text-muted">{t(REFUSAL_TEXT.not_open.body)}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {(!focusedBooked || focused.state === 'open') && <Action s={focused} canJoin={canJoin} paid={isPaid(focused)} onSale={onSale} t={t} label={buyLabel} big />}
            {focusedBooked && <CalendarLink classId={focused.class_id} date={focused.class_date} label={t('Add to calendar')} />}
          </div>
        </section>
      ) : selected ? (
        <Notice tone="warning" title={t(scheduleError ? REFUSAL_TEXT.unavailable.title : REFUSAL_TEXT.bad_request.title)}>
          <a href="#timetable" className="inline-flex min-h-tap items-center underline">{t('See live timetable')}</a>
        </Notice>
      ) : null}

      {!canJoin && (
        <Notice title={t('Unlimited live classes come with BAYSE Inner Circle')}>
          {t('Every live class is included with Inner Circle, as many as you like.')} <Link href="/join?plan=club&billing=28_days" className="underline">{billing.hadMembership ? t('See Inner Circle') : t('Try it free for 7 days')}</Link>{onSale ? <>. {t('Or book one class on its own for {price}: tap the button on any class below and pay when you book.', { price: classPrice })}</> : '.'}
        </Notice>
      )}

      {next && next !== focused && (
        <div className="ink-panel p-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{next.state === 'open' ? (new Date(next.starts_ts) <= new Date() ? t('On now') : t('Room open · starts soon')) : next.class_date === today ? t('Next today') : t('Next live')}</p>
          <p className="mt-1 font-display text-2xl font-extrabold uppercase">{next.class_date !== today ? `${shortDay(next.class_date)} · ` : ''}{at(next.starts_at)} · {next.name}</p>
          <p className="text-sm text-muted">{t('{n} min', { n: next.minutes })} · {going(next.booked, next.mine)} · {t('camera on for pointers, or off')}</p>
          <div className="mt-4"><Action s={next} canJoin={canJoin} paid={isPaid(next)} onSale={onSale} t={t} label={buyLabel} big /></div>
        </div>
      )}

      <section id="bookings" aria-labelledby="bookings-title" className="scroll-mt-24">
        <h2 id="bookings-title" className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{t('My bookings')}</h2>
        {mine.length ? (
          <ul className="divide-y divide-stone border border-stone">
            {mine.map((s) => (
              <li key={sessionId(s.class_id, s.class_date)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4">
                <span className="min-w-[155px] flex-1"><Link href={liveSessionPath(s.class_id, s.class_date)} className="block font-semibold underline underline-offset-4">{s.name}</Link><span className="text-sm text-muted">{shortDay(s.class_date)} · {at(s.starts_at)} · {going(s.booked, true)}</span></span>
                {s.state === 'cancelled' ? <span className="text-xs font-bold uppercase text-clay">{t('Class cancelled')}</span> : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <CalendarLink classId={s.class_id} date={s.class_date} label={t('Add to calendar')} />
                    {s.state === 'open' ? <JoinLink s={s} t={t} />
                      : isPaid(s) ? <span className="inline-flex min-h-[38px] items-center border border-ink px-3 text-xs font-bold uppercase" data-paid-single>{t('✓ Paid')}</span>
                      : <form action={cancelBooking}><Hidden s={s} /><FormButton className="min-h-tap text-sm text-muted underline">{t('Cancel')}</FormButton></form>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="border border-dashed border-stone p-4 text-sm text-muted">{scheduleError ? t(REFUSAL_TEXT.unavailable.title) : canJoin ? t('No classes booked yet. Pick one below and it will show here.') : t('Your booked classes will show here.')}</p>}
        {mine.some(isPaid) && <p className="mt-2 text-xs text-muted">{t('A single class is one paid place in that class. To change it, contact us before the class starts.')}</p>}
      </section>

      {past.length > 0 && (
        // Class history for single classes, with the way into Inner Circle on a completed booking.
        <section id="history" className="scroll-mt-16" data-single-history>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{t('Your single classes')}</h2>
          <ul className="divide-y divide-stone border border-stone">
            {past.map((p) => (
              <li key={p.purchase_id} className="p-4">
                <span className="block font-semibold">{new Date(p.starts_ts).toLocaleDateString(tag, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })} · {p.name}</span>
                <span className="text-sm text-muted">{p.status === 'refunded' ? t('Refunded') : p.status === 'refund_due' ? t('Being refunded') : t('Completed')} · {money(p.amount_pence, p.amount_pence === DROP_IN_MINOR.eur ? 'eur' : 'gbp', locale)}</span>
                {p.status === 'paid' && upsell && (
                  <span className="mt-2 block text-sm" data-upsell>{t(upsell.text)} <Link href={upsell.href} className="font-bold underline">{t(upsell.cta)}</Link></span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Booking single classes: what Inner Circle adds and how the prices compare. Never shown to members. */}
      {!canJoin && onSale && <InnerCirclePitch upsell={upsell} when={past.some((p) => p.status === 'paid') ? 'after' : 'before'} />}

      <section id="timetable" aria-labelledby="timetable-title" className="scroll-mt-24 space-y-4">
        <h2 id="timetable-title" className="text-[26px]">{t('Live timetable')}</h2>
        {days.length > 1 && (
          <nav aria-label={t('Jump to a day')} className="grid grid-cols-3 gap-1 min-[370px]:grid-cols-4 md:grid-cols-7">
            {days.map((day) => <a key={day} href={`#day-${day}`} className="grid min-h-tap place-items-center border border-stone bg-surface px-2 py-1 text-center text-xs font-semibold hover:border-ink">{day === today || day === tomorrow ? dayLabel(day) : shortDay(day)}</a>)}
          </nav>
        )}
        {!days.length && <p className="border border-dashed border-stone p-4 text-sm text-muted">{scheduleError ? t('Live classes are unavailable right now') : t('No upcoming live classes')}</p>}
        {days.map((day) => (
          <section id={`day-${day}`} key={day} className="scroll-mt-24">
            <h3 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{dayLabel(day)}</h3>
            <div className="space-y-2">
              {upcoming.filter((slot) => slot.class_date === day).map((slot) => {
                const details = info.get(slot.class_id);
                return (
                  <Card key={slot.class_id} className="flex flex-wrap items-center gap-x-4 gap-y-3 !p-4">
                    <span className="w-14 shrink-0 font-display text-lg font-extrabold">{at(slot.starts_at)}</span>
                    <span className="min-w-[120px] flex-1">
                      <span className="block font-semibold">{slot.name}</span>
                      <span className="block text-sm text-muted">{t('{n} min', { n: slot.minutes })} · {t(details?.level ?? 'All levels')} · {t(details ? equipmentText(details) : 'Mat')}{details?.instructors.length ? ` · ${t('with {names}', { names: details.instructors.join(' & ') })}` : ''}</span>
                      <span className="mt-0.5 block text-xs text-muted">{going(slot.booked, slot.mine)}</span>
                    </span>
                    <Action s={slot} canJoin={canJoin} paid={isPaid(slot)} onSale={onSale} t={t} label={buyLabel} />
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </section>
      {soon.length > 0 && (
        <section id="coming-soon" className="scroll-mt-16">
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Coming soon · {n} more classes a week', { n: soon.length })}</h2>
          <p className="mb-2 text-sm text-muted">{t('We’re growing to {n} live classes a week. These aren’t bookable yet. Tap Notify me and we’ll tell you in the app when one launches.', { n: all.length })}</p>
          <div className="space-y-2">
            {soon.map((c) => {
              const on = wanted.has(c.id);
              return (
                <Card key={c.id} className="flex items-center gap-4 !p-4 border-dashed">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold uppercase tracking-[0.1em] text-muted">{t(DAYS[c.weekday - 1])} · {at(c.starts_at)} · {t('Coming soon')}</span>
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-sm text-muted">{t('{n} min', { n: c.minutes })} · {t(c.level ?? 'All levels')} · {t(equipmentText(c))}</span>
                  </span>
                  <form action={toggleInterest}><input type="hidden" name="class_id" value={c.id} /><input type="hidden" name="on" value={on ? '0' : '1'} />
                    <FormButton className={`${on ? buttonClass('solid') : buttonClass('secondary')} !min-h-[38px] !px-3 text-xs`}>{on ? `✓ ${t('Notifying you')}` : t('Notify me')}</FormButton>
                  </form>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <p className="text-xs text-muted">{t('Every class is 40 minutes: a 5-minute warm-up, 30-minute main class and 5-minute cool-down. Joining opens the class here in the Club, with no app to install. You wait in the lobby until your instructor lets everyone in. If you are pregnant, postnatal or injured, tell your instructor at the start and they will give you options.')}</p>
    </main>
  );
}
