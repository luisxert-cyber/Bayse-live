import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { requireHealthCheck } from '@/lib/health/gate';
import { createClient } from '@/lib/supabase/server';
import { Card, Notice, buttonClass } from '@/components/ui';
import { bookClass, cancelBooking, toggleInterest } from './actions';
import { roomPath, sessionId } from '@/lib/live/session';
import { bookPath, innerCircleUpsell } from '@/lib/live/drop-in';
import { DROP_IN_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { HTML_LANG } from '@/lib/i18n/config';
import { clockTime } from '@/lib/daily/countdown';
import type { Translate } from '@/lib/i18n/translate';
import { loadBilling } from '@/lib/billing/trial';
import { InnerCirclePitch } from '@/components/live/InnerCirclePitch';
import { DAYS, equipmentText, type TimetableClass } from '@/lib/site/timetable';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Live') };
}
export const dynamic = 'force-dynamic';

// A single class the member has paid for on its own (not through a membership).
type Paid = { purchase_id: string; class_id: string; class_date: string; name: string; minutes: number; starts_ts: string; status: string; amount_pence: number; finished: boolean };
type Slot = { class_id: string; class_date: string; starts_at: string; name: string; minutes: number; starts_ts: string; booked: number; mine: boolean; state: 'upcoming' | 'open' | 'finished' | 'cancelled' };



function Hidden({ s }: { s: Slot }) {
  return <><input type="hidden" name="class_id" value={s.class_id} /><input type="hidden" name="class_date" value={s.class_date} /></>;
}

/** Opens the class inside the Club (the Zoom meeting, embedded). Only shown on a class the member has booked, once the room is open. */
function JoinLink({ s, t, size = '!min-h-[38px] !px-4 text-sm' }: { s: Slot; t: Translate; size?: string }) {
  // A plain link, so the room always starts from a full page load (Zoom takes over the whole window).
  // eslint-disable-next-line @next/next/no-html-link-for-pages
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

export default async function Live({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { t, locale } = await getI18n();
  const user = await requireUser('/live');
  await requireHealthCheck('/live');
  const sp = await searchParams;
  const tag = HTML_LANG[locale];
  const at = (time: string) => clockTime(time, locale);
  const dayLabel = (iso: string, i: number) => (i === 0 ? t('Today') : i === 1 ? t('Tomorrow') : new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const going = (n: number, mine: boolean) => (n === 0 ? t('Be the first to book') : mine ? (n === 1 ? t('You are booked') : t('You + {n} booked', { n: n - 1 })) : t('{n} booked', { n }));
  // A single class costs £9.99, or €11.99 for someone using the Club in a euro language.
  const cur = currencyForLocale(locale);
  const classPrice = money(DROP_IN_MINOR[cur], cur, locale);
  const buyLabel = t('Book this live class · {price}', { price: classPrice });
  const supabase = await createClient();
  const [{ data }, { data: entitled }, { data: roles }, { data: timetable }, { data: interest }, { data: bought }, billing, { data: single }] = await Promise.all([
    supabase.rpc('live_schedule', { p_days: 7 }),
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
        <h1 className="text-[30px] leading-none">{t('Live')}</h1>
        <p className="mt-2 text-muted">{t('Live classes, UK time. Book your place, then join here in the Club from 15 minutes before the start.')}</p>
      </div>

      {sp.e && <Notice tone="error">{t(sp.e)}</Notice>}
      {sp.ok === 'booked' && <Notice tone="success" title={t('You are booked')}>{mine.some((s) => s.state === 'open') ? t('The room is open. Tap Join live class in My bookings.') : t('The Join live class button appears here 15 minutes before the class starts.')}</Notice>}
      {sp.ok === 'left' && <Notice tone="success" title={t('You have left the class')}>{t('Well done for showing up. You can rejoin from My bookings until the class ends.')}</Notice>}
      {sp.ok === 'cancelled' && <Notice tone="success">{t('Booking cancelled.')}</Notice>}
      {sp.ok === 'notify' && <Notice tone="success" title={t('We’ll let you know')}>{t('You’ll get a notice in the app when that class launches. You can change your mind any time.')}</Notice>}
      {sp.ok === 'unnotify' && <Notice tone="success">{t('Removed. We won’t notify you about that class.')}</Notice>}

      {!canJoin && (
        <Notice title={t('Unlimited live classes come with BAYSE Inner Circle')}>
          {t('Every live class is included with Inner Circle, as many as you like.')} <Link href="/join?plan=club&billing=28_days" className="underline">{billing.hadMembership ? t('See Inner Circle') : t('Try it free for 7 days')}</Link>{onSale ? <>. {t('Or book one class on its own for {price}: tap the button on any class below and pay when you book.', { price: classPrice })}</> : '.'}
        </Notice>
      )}

      {next && (
        <div className="ink-panel p-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{next.state === 'open' ? (new Date(next.starts_ts) <= new Date() ? t('On now') : t('Room open · starts soon')) : t('Next today')}</p>
          <p className="mt-1 font-display text-2xl font-extrabold uppercase">{at(next.starts_at)} · {next.name}</p>
          <p className="text-sm text-muted">{t('{n} min', { n: next.minutes })} · {going(next.booked, next.mine)} · {t('camera on for pointers, or off')}</p>
          <div className="mt-4"><Action s={next} canJoin={canJoin} paid={isPaid(next)} onSale={onSale} t={t} label={buyLabel} big /></div>
        </div>
      )}

      <section id="bookings" className="scroll-mt-16">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{t('My bookings')}</h2>
        {mine.length ? (
          <ul className="divide-y divide-stone border border-stone">
            {mine.map((s) => (
              <li key={`${s.class_id}-${s.class_date}`} className="flex items-center gap-3 p-4">
                <span className="min-w-0 flex-1"><span className="block font-semibold">{shortDay(s.class_date)} · {at(s.starts_at)}</span><span className="text-sm text-muted">{s.name} · {going(s.booked, true)}</span></span>
                {s.state === 'open'
                  ? <JoinLink s={s} t={t} />
                  : s.state === 'cancelled' ? <span className="text-xs font-bold uppercase text-clay">{t('Class cancelled')}</span>
                  : isPaid(s) ? <span className="inline-flex min-h-[38px] items-center border border-ink px-3 text-xs font-bold uppercase" data-paid-single>{t('✓ Paid')}</span>
                  : <form action={cancelBooking}><Hidden s={s} /><FormButton className="px-2 py-2 text-sm text-muted underline">{t('Cancel')}</FormButton></form>}
              </li>
            ))}
          </ul>
        ) : <p className="border border-dashed border-stone p-4 text-sm text-muted">{canJoin ? t('No classes booked yet. Pick one below and it will show here.') : t('Your booked classes will show here.')}</p>}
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

      {days.map((d, i) => (
        <section key={d}>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.1em]">{dayLabel(d, i)}</h2>
          <div className="space-y-2">
            {slots.filter((s) => s.class_date === d).map((s) => (
              <Card key={s.class_id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 !p-4 ${s.state === 'finished' || s.state === 'cancelled' ? 'opacity-50' : ''}`}>
                <span className="w-14 shrink-0 font-display text-lg font-extrabold">{at(s.starts_at)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-sm text-muted">{t('{n} min', { n: s.minutes })} · {t(info.get(s.class_id)?.level ?? 'All levels')} · {t(info.get(s.class_id) ? equipmentText(info.get(s.class_id)!) : 'Mat')}{info.get(s.class_id)?.instructors.length ? ` · ${t('with {names}', { names: info.get(s.class_id)!.instructors.join(' & ') })}` : ''}</span>
                  {s.state !== 'finished' && s.state !== 'cancelled' && <span className="mt-0.5 block text-xs text-muted">{going(s.booked, s.mine)}</span>}
                </span>
                <Action s={s} canJoin={canJoin} paid={isPaid(s)} onSale={onSale} t={t} label={buyLabel} />
              </Card>
            ))}
          </div>
        </section>
      ))}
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
