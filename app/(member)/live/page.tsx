import Link from 'next/link';
import { RecordingNotice } from '@/components/live/RecordingNotice';
import { requireUser } from '@/lib/auth/session';
import { requireHealthCheck } from '@/lib/health/gate';
import { createClient } from '@/lib/supabase/server';
import { Card, Notice, buttonClass } from '@/components/ui';
import { bookClass, cancelBooking, toggleInterest } from './actions';
import { roomPath, sessionId } from '@/lib/live/session';
import { DROP_IN_LABEL, DROP_IN_PENCE, bookPath, innerCircleUpsell } from '@/lib/live/drop-in';
import { gbp } from '@/lib/billing/offer-math';
import { loadBilling } from '@/lib/billing/trial';
import { InnerCirclePitch } from '@/components/live/InnerCirclePitch';
import { DAYS, equipmentText, clock, type TimetableClass } from '@/lib/site/timetable';

export const metadata = { title: 'Live' };
export const dynamic = 'force-dynamic';

// A single class the member has paid for on its own (not through a membership).
type Paid = { purchase_id: string; class_id: string; class_date: string; name: string; minutes: number; starts_ts: string; status: string; amount_pence: number; finished: boolean };
type Slot = { class_id: string; class_date: string; starts_at: string; name: string; minutes: number; starts_ts: string; booked: number; mine: boolean; state: 'upcoming' | 'open' | 'finished' | 'cancelled' };

const pretty = (t: string) => { const h = Number(t.slice(0, 2)); const m = t.slice(3, 5); return `${h % 12 || 12}${m === '00' ? '' : `:${m}`}${h < 12 ? 'am' : 'pm'}`; };
const dayLabel = (iso: string, i: number) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const going = (n: number, mine: boolean) => (n === 0 ? 'Be the first to book' : mine ? (n === 1 ? 'You are booked' : `You + ${n - 1} booked`) : `${n} booked`);

function Hidden({ s }: { s: Slot }) {
  return <><input type="hidden" name="class_id" value={s.class_id} /><input type="hidden" name="class_date" value={s.class_date} /></>;
}

/** Opens the class inside the Club (the Zoom meeting, embedded). Only shown on a class the member has booked, once the room is open. */
function JoinLink({ s, size = '!min-h-[38px] !px-4 text-sm' }: { s: Slot; size?: string }) {
  // A plain link, so the room always starts from a full page load (Zoom takes over the whole window).
  // eslint-disable-next-line @next/next/no-html-link-for-pages
  return <a href={roomPath(s.class_id, s.class_date)} data-join-live className={`${buttonClass('solid')} ${size} whitespace-nowrap`}>Join live class</a>;
}

/** "Book this live class · £9.99": the payment step for one place in this class. */
function BuyLink({ s, size = '!min-h-[38px] !px-4 text-sm' }: { s: Slot; size?: string }) {
  return <Link href={bookPath(sessionId(s.class_id, s.class_date))} data-book-single className={`${buttonClass('secondary')} ${size} w-full text-center sm:w-auto`}>{DROP_IN_LABEL}</Link>;
}

/**
 * The one button a class needs right now.
 * - Plan includes live classes (or BAYSE staff): book, join (booked, from 15 minutes before) or nothing once it has finished.
 * - No live classes in their plan: join if they have paid for this class on its own, otherwise the single-class button.
 */
function Action({ s, canJoin, paid, onSale, big = false }: { s: Slot; canJoin: boolean; paid: boolean; onSale: boolean; big?: boolean }) {
  const size = big ? '' : '!min-h-[38px] !px-4 text-sm';
  if (s.state === 'cancelled') return <span className="text-xs font-bold uppercase text-clay">Cancelled</span>;
  if (s.state === 'finished') return <span className="text-xs text-muted">Finished</span>;
  if (!canJoin && !paid) return onSale ? <BuyLink s={s} size={size} /> : <span className="text-xs text-muted">Inner Circle</span>;
  if (s.state === 'open' && s.mine) return <JoinLink s={s} size={size} />;
  if (s.state === 'open') return <form action={bookClass}><Hidden s={s} /><button className={`${buttonClass('solid')} ${size} whitespace-nowrap`}>Book to join</button></form>;
  if (s.mine) return <span className={`inline-flex items-center border border-ink px-3 text-xs font-bold uppercase ${big ? 'min-h-[44px]' : 'min-h-[38px]'}`}>✓ Booked</span>;
  return <form action={bookClass}><Hidden s={s} /><button className={`${buttonClass('secondary')} ${size}`}>Book</button></form>;
}

export default async function Live({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const user = await requireUser('/live');
  await requireHealthCheck('/live');
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: entitled }, { data: roles }, { data: timetable }, { data: interest }, { data: bought }, billing, { data: single }, { data: recordingClasses }] = await Promise.all([
    supabase.rpc('live_schedule', { p_days: 7 }),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    supabase.from('user_roles').select('role'),
    supabase.rpc('public_timetable'),
    supabase.from('live_class_interest').select('class_id'),
    supabase.rpc('my_live_class_purchases'),
    loadBilling(supabase, user.id),
    supabase.rpc('single_class_on_sale'),
    supabase.from('live_classes').select('id').eq('record_for_replay', true),
  ]);
  const planned = new Set((recordingClasses ?? []).map((c) => c.id));
  const onSale = single === true;
  const all = (timetable ?? []) as TimetableClass[];
  const info = new Map(all.map((c) => [c.id, c]));
  const soon = all.filter((c) => c.status === 'coming_soon');
  const wanted = new Set((interest ?? []).map((i) => i.class_id as string));
  const slots = (data ?? []) as Slot[];
  const canJoin = entitled === true || (roles ?? []).some((r) => ['admin', 'super_admin', 'virtual_assistant'].includes(r.role as string));
  const days = [...new Set(slots.map((s) => s.class_date))];
  const next = slots.find((s) => s.state !== 'finished' && s.state !== 'cancelled' && (s.state === 'open' || s.class_date === days[0]));
  // Single classes paid for on their own: these can be joined without a membership, for that class only.
  const purchases = (bought ?? []) as Paid[];
  const paidFor = new Set(purchases.filter((p) => p.status === 'paid').map((p) => sessionId(p.class_id, p.class_date)));
  const isPaid = (s: Slot) => paidFor.has(sessionId(s.class_id, s.class_date));
  // Someone without live classes in their plan only has the bookings they paid for.
  const mine = slots.filter((s) => s.mine && s.state !== 'finished' && (canJoin || isPaid(s)));
  const past = purchases.filter((p) => p.finished || p.status !== 'paid').slice(0, 5);
  const upsell = innerCircleUpsell({ subscribed: billing.subscribed, hadMembership: billing.hadMembership, hasLiveAccess: canJoin });

  return (
    <main className="page space-y-5">
      <div>
        <h1 className="text-[30px] leading-none">Live</h1>
        <p className="mt-2 text-muted">Live classes, UK time. Book your place, then join here in the Club from 15 minutes before the start.</p>
      </div>

      {sp.e && <Notice tone="error">{sp.e}</Notice>}
      {sp.ok === 'booked' && <Notice tone="success" title="You are booked">{mine.some((s) => s.state === 'open') ? 'The room is open. Tap Join live class in My bookings.' : 'The Join live class button appears here 15 minutes before the class starts.'}</Notice>}
      {sp.ok === 'left' && <Notice tone="success" title="You have left the class">Well done for showing up. You can rejoin from My bookings until the class ends.</Notice>}
      {sp.ok === 'cancelled' && <Notice tone="success">Booking cancelled.</Notice>}
      {sp.ok === 'notify' && <Notice tone="success" title="We’ll let you know">You’ll get a notice in the app when that class launches. You can change your mind any time.</Notice>}
      {sp.ok === 'unnotify' && <Notice tone="success">Removed. We won’t notify you about that class.</Notice>}

      {!canJoin && (
        <Notice title="Unlimited live classes come with BAYSE Inner Circle">
          Every live class is included with Inner Circle, as many as you like. <Link href="/join?plan=club&billing=year" className="underline">{billing.hadMembership ? 'See Inner Circle' : 'Try it free for 7 days'}</Link>{onSale ? <>. Or book one class on its own for {gbp(DROP_IN_PENCE)}: tap the button on any class below and pay when you book.</> : '.'}
        </Notice>
      )}

      {next && (
        <div className="ink-panel p-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{next.state === 'open' ? (new Date(next.starts_ts) <= new Date() ? 'On now' : 'Room open · starts soon') : 'Next today'}</p>
          <p className="mt-1 font-display text-2xl font-extrabold uppercase">{pretty(next.starts_at)} · {next.name}</p>
          <p className="text-sm text-muted">{next.minutes} min · {going(next.booked, next.mine)} · camera on for pointers, or off</p>
          {planned.has(next.class_id) && <RecordingNotice className="mt-2 text-sm" />}
          <div className="mt-4"><Action s={next} canJoin={canJoin} paid={isPaid(next)} onSale={onSale} big /></div>
        </div>
      )}

      <section id="bookings" className="scroll-mt-16">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">My bookings</h2>
        {mine.length ? (
          <ul className="divide-y divide-stone border border-stone">
            {mine.map((s) => (
              <li key={`${s.class_id}-${s.class_date}`} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{shortDay(s.class_date)} · {pretty(s.starts_at)}</p>
                  <p className="text-sm text-muted">{s.name} · {going(s.booked, true)}</p>
                  {s.state !== 'cancelled' && planned.has(s.class_id) && <RecordingNotice className="mt-1 text-xs text-muted" />}
                </div>
                {s.state === 'open'
                  ? <JoinLink s={s} />
                  : s.state === 'cancelled' ? <span className="text-xs font-bold uppercase text-clay">Class cancelled</span>
                  : isPaid(s) ? <span className="inline-flex min-h-[38px] items-center border border-ink px-3 text-xs font-bold uppercase" data-paid-single>✓ Paid</span>
                  : <form action={cancelBooking}><Hidden s={s} /><button className="px-2 py-2 text-sm text-muted underline">Cancel</button></form>}
              </li>
            ))}
          </ul>
        ) : <p className="border border-dashed border-stone p-4 text-sm text-muted">{canJoin ? 'No classes booked yet. Pick one below and it will show here.' : 'Your booked classes will show here.'}</p>}
        {mine.some(isPaid) && <p className="mt-2 text-xs text-muted">A single class is one paid place in that class. To change it, contact us before the class starts.</p>}
      </section>

      {past.length > 0 && (
        // Class history for single classes, with the way into Inner Circle on a completed booking.
        <section id="history" className="scroll-mt-16" data-single-history>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">Your single classes</h2>
          <ul className="divide-y divide-stone border border-stone">
            {past.map((p) => (
              <li key={p.purchase_id} className="p-4">
                <span className="block font-semibold">{new Date(p.starts_ts).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })} · {p.name}</span>
                <span className="text-sm text-muted">{p.status === 'refunded' ? 'Refunded' : p.status === 'refund_due' ? 'Being refunded' : 'Completed'} · {gbp(p.amount_pence)}</span>
                {p.status === 'paid' && upsell && (
                  <span className="mt-2 block text-sm" data-upsell>{upsell.text} <Link href={upsell.href} className="font-bold underline">{upsell.cta}</Link></span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Booking single classes: what Inner Circle adds and how the prices compare. Never shown to members. */}
      {!canJoin && onSale && <InnerCirclePitch upsell={upsell} when={past.some((p) => p.status === 'paid') ? 'after' : 'before'} />}

      {days.map((d, i) => (
        <section key={d}>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{dayLabel(d, i)}</h2>
          <div className="space-y-2">
            {slots.filter((s) => s.class_date === d).map((s) => (
              <Card key={s.class_id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 !p-4 ${s.state === 'finished' || s.state === 'cancelled' ? 'opacity-50' : ''}`}>
                <span className="w-14 shrink-0 font-display text-lg font-extrabold">{pretty(s.starts_at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-sm text-muted">{s.minutes} min · {info.get(s.class_id)?.level ?? 'All levels'} · {info.get(s.class_id) ? equipmentText(info.get(s.class_id)!) : 'Mat'}{info.get(s.class_id)?.instructors.length ? ` · with ${info.get(s.class_id)!.instructors.join(' and ')}` : ''}</span>
                  {s.state !== 'finished' && s.state !== 'cancelled' && <span className="mt-0.5 block text-xs text-muted">{going(s.booked, s.mine)}</span>}
                </span>
                <Action s={s} canJoin={canJoin} paid={isPaid(s)} onSale={onSale} />
                {s.state !== 'finished' && s.state !== 'cancelled' && planned.has(s.class_id) && <RecordingNotice className="basis-full text-xs text-muted" />}
              </Card>
            ))}
          </div>
        </section>
      ))}
      {soon.length > 0 && (
        <section id="coming-soon" className="scroll-mt-16">
          <h2 className="text-sm font-bold uppercase tracking-[0.1em]">Coming soon · {soon.length} more classes a week</h2>
          <p className="mb-2 text-sm text-muted">We’re growing to {all.length} live classes a week. These aren’t bookable yet. Tap Notify me and we’ll tell you in the app when one launches.</p>
          <div className="space-y-2">
            {soon.map((c) => {
              const on = wanted.has(c.id);
              return (
                <Card key={c.id} className="flex items-center gap-4 !p-4 border-dashed">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold uppercase tracking-[0.1em] text-muted">{DAYS[c.weekday - 1]} · {clock(c.starts_at)} · Coming soon</span>
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-sm text-muted">{c.minutes} min · {c.level} · {equipmentText(c)}</span>
                  </span>
                  <form action={toggleInterest}><input type="hidden" name="class_id" value={c.id} /><input type="hidden" name="on" value={on ? '0' : '1'} />
                    <button className={`${on ? buttonClass('solid') : buttonClass('secondary')} !min-h-[38px] !px-3 text-xs`}>{on ? '✓ Notifying you' : 'Notify me'}</button>
                  </form>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <p className="text-xs text-muted">Every class is 40 minutes: a 5-minute warm-up, 30-minute main class and 5-minute cool-down. Joining opens the class here in the Club, with no app to install. You wait in the lobby until your instructor lets everyone in. If you are pregnant, postnatal or injured, tell your instructor at the start and they will give you options.</p>
    </main>
  );
}
