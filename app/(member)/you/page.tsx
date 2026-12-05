import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { loadMember, fmtDate } from '@/lib/data/member';
import { createClient } from '@/lib/supabase/server';
import { Card, Notice, buttonClass } from '@/components/ui';
import { ProfileForm } from '@/components/you/ProfileForm';
import { ukDateTime } from '@/lib/teach/format';
import { cancelBooking } from '../live/actions';
import { liveSessionPath, roomPath, sessionId } from '@/lib/live/session';
import { cancelMySession } from './sessions/actions';
import { openBillingPortal } from './actions';
import { tx } from '@/lib/i18n/translate';
import { getI18n } from '@/lib/i18n/server';
import { HTML_LANG } from '@/lib/i18n/config';
import { googleHealthConfig } from '@/lib/daily/google-health';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('You') };
}
export const dynamic = 'force-dynamic';

const ROWS = [
  { href: '/you/progress', label: tx('Progress, points and rewards') },
  { href: '/nourish', label: tx('Nutrition: recipes and shopping list') },
  { href: '/you/personalise', label: tx('Personalise BAYSE') },
  { href: '/you/health', label: tx('Health check and safety') },
  { href: '/you/devices', label: tx('My devices') },
  { href: '/you/privacy', label: tx('Privacy and your data') },
];
const SUB: Record<string, string> = { trialing: tx('Free trial'), active: tx('Active'), past_due: tx('Payment overdue'), unpaid: tx('Unpaid'), paused: tx('Paused') };

type Slot = { class_id: string; class_date: string; starts_at: string; name: string; minutes: number; starts_ts: string; mine: boolean; state: string };
type Session = { id: string; starts_at: string; minutes: number; status: string; instructors: { display_name: string } | null };
type LivePurchase = { class_id: string; class_date: string; status: string };

// You: the member's hub. Everything booked, with cancel; membership and billing; then settings.
export default async function You({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, locale } = await getI18n();
  const user = await requireUser('/you');
  const sp = await searchParams;
  const supabase = await createClient();
  const [m, { data: sched, error: scheduleError }, { data: priv, error: sessionError }, { data: settings }, { data: credits }, { data: purchases, error: purchaseError }, { data: liveAccess }, { data: coachingAccess }] = await Promise.all([
    loadMember(user.id),
    supabase.rpc('live_schedule', { p_days: 14 }),
    supabase.from('private_sessions').select('id, starts_at, minutes, status, instructors(display_name)').eq('member_id', user.id).in('status', ['requested', 'confirmed']).order('starts_at').limit(20),
    supabase.from('booking_settings').select('cancel_cutoff_hours').single(),
    supabase.from('coaching_credits').select('id, expires_at, session_id').eq('user_id', user.id).gt('expires_at', new Date().toISOString()).order('expires_at'),
    supabase.rpc('my_live_class_purchases'),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    supabase.rpc('has_entitlement', { k: 'individual_coaching' }),
  ]);
  const tag = HTML_LANG[locale];
  const now = Date.now();
  const cutoff = settings?.cancel_cutoff_hours ?? 12;
  const classes = ((sched ?? []) as Slot[]).filter((s) => s.mine && s.state !== 'finished');
  const paidFor = new Set(((purchases ?? []) as LivePurchase[]).filter((p) => p.status === 'paid').map((p) => sessionId(p.class_id, p.class_date)));
  const canLive = liveAccess === true || m.roles.some((role) => ['admin', 'super_admin', 'virtual_assistant'].includes(role.role));
  const sessions = ((priv ?? []) as unknown as Session[]).filter((s) => new Date(s.starts_at).getTime() + s.minutes * 60000 > now);
  const items = [
    ...classes.map((c) => ({ kind: 'class' as const, at: new Date(c.starts_ts).getTime(), c })),
    ...sessions.map((s) => ({ kind: 'session' as const, at: new Date(s.starts_at).getTime(), s })),
  ].sort((a, b) => a.at - b.at);
  const sub = m.subscription && !['canceled', 'incomplete', 'incomplete_expired'].includes(m.subscription.status) ? m.subscription : null;
  const free = (credits ?? []).filter((c) => !c.session_id);

  return (
    <main className="page space-y-5">
      <h1 className="text-xl font-semibold">{t('You')}</h1>
      <nav aria-label={t('You')} className="flex flex-wrap gap-2">
        {googleHealthConfig() && <Link href="/you/wearables" className={`${buttonClass('secondary')} !px-3`}>{t('Wearables')}</Link>}
        <Link href="/you/sessions" className={`${buttonClass('secondary')} !px-3`}>{t('My 1-to-1s')}</Link>
        {coachingAccess === true && <Link href="/you/coaching" className={`${buttonClass('secondary')} !px-3`}>{t('My coach (BAYSE Black)')}</Link>}
        <Link href="/you/membership" className={`${buttonClass('secondary')} !px-3`}>{t('Membership')}</Link>
      </nav>
      {sp.cancelled === 'class' && <Notice tone="success">{t('Class booking cancelled.')}</Notice>}
      {sp.cancelled && sp.cancelled !== 'class' && <Notice tone="success">{sp.cancelled === 'late_cancelled' ? t('1-to-1 cancelled. As it was under {hours} hours before, the session can’t be refunded.', { hours: cutoff }) : t('1-to-1 cancelled. Your credit or payment comes back to you.')}</Notice>}
      {sp.error && <Notice tone="error">{t(sp.error)}</Notice>}

      <section id="bookings" aria-labelledby="account-bookings" className="scroll-mt-24">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 id="account-bookings" className="text-sm font-bold uppercase tracking-[0.1em]">{t('My bookings')}</h2><Link href="/live#timetable" className="inline-flex min-h-tap items-center text-sm underline">{t('Book a class')}</Link></div>
        {(scheduleError || sessionError) && <Notice tone="warning">{t('Some bookings couldn’t load. Please try again shortly.')}</Notice>}
        {items.length ? (
          <ul className="divide-y divide-stone border border-stone">
            {items.map((it) => {
              if (it.kind === 'class') {
                const paid = paidFor.has(sessionId(it.c.class_id, it.c.class_date));
                const classHref = liveSessionPath(it.c.class_id, it.c.class_date);
                return (
                  <li key={`c-${it.c.class_id}-${it.c.class_date}`} className="flex flex-wrap items-center gap-3 p-4">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{ukDateTime(it.c.starts_ts, tag)}</span>
                      <span className="text-sm text-muted">{t('Live class')} · {it.c.name} · {t('{n} min', { n: it.c.minutes })}</span>
                    </span>
                    {it.c.state === 'cancelled' ? <span className="text-xs font-bold uppercase text-clay">{t('Class cancelled')}</span>
                      : it.c.state === 'open' && (canLive || paid)
                        // The room always starts from a full page load.
                        // eslint-disable-next-line @next/next/no-html-link-for-pages
                        ? <a href={roomPath(it.c.class_id, it.c.class_date)} data-join-live className={`${buttonClass('solid')} !px-4 text-sm`}>{t('Join live class')}</a>
                        : paid || purchaseError || it.c.state === 'open'
                          ? <Link href={classHref} className="inline-flex min-h-tap items-center text-sm underline">{t('See class')}</Link>
                          : <form action={cancelBooking}>
                            <input type="hidden" name="class_id" value={it.c.class_id} />
                            <input type="hidden" name="class_date" value={it.c.class_date} />
                            <input type="hidden" name="back" value="/you" />
                            <FormButton className="min-h-tap px-2 py-2 text-sm text-muted underline">{t('Cancel')}</FormButton>
                          </form>}
                  </li>
                );
              }
              return (
                <li key={`s-${it.s.id}`} className="flex flex-wrap items-center gap-3 p-4">
                  <Link href={`/you/sessions#session-${it.s.id}`} className="min-w-0 flex-1">
                    <span className="block font-semibold underline underline-offset-4">{ukDateTime(it.s.starts_at, tag)}</span>
                    <span className="text-sm text-muted">{t('1-to-1')} · {it.s.instructors?.display_name ?? t('Instructor')} · {it.s.status === 'confirmed' ? t('confirmed') : t('waiting for your instructor')}</span>
                  </Link>
                  {it.at > now && <form action={cancelMySession}>
                    <input type="hidden" name="id" value={it.s.id} />
                    <input type="hidden" name="back" value="/you" />
                    <FormButton className="min-h-tap px-2 py-2 text-sm text-muted underline">{it.s.status === 'confirmed' && it.at - now < cutoff * 3600000 ? t('Cancel (no refund)') : t('Cancel')}</FormButton>
                  </form>}
                </li>
              );
            })}
          </ul>
        ) : !(scheduleError || sessionError) && <p className="border border-dashed border-stone p-4 text-sm text-muted">{t('Nothing booked yet.')} <Link href="/live" className="underline">{t('Book a live class')}</Link> · <Link href="/instructors" className="underline">{t('Book a 1-to-1')}</Link></p>}
        <p className="mt-2 text-xs text-muted">{t('Membership live classes can be cancelled any time. 1-to-1s are free to cancel up to {hours} hours before.', { hours: cutoff })} <Link href="/you/sessions" className="underline">{t('All my 1-to-1s')}</Link></p>
      </section>

      <Card>
        <p className="eyebrow">{t('Membership')}</p>
        {sub ? (
          <div className="mt-2 space-y-1">
            <p className="font-medium">{sub.plans?.name ?? t('BAYSE membership')} · {SUB[sub.status] ? t(SUB[sub.status]) : sub.status}</p>
            {sub.status === 'trialing' && sub.trial_end && <p className="text-sm text-muted">{t('Free trial until {date}. Your first payment is taken then.', { date: fmtDate(sub.trial_end, tag) })}</p>}
            {sub.status !== 'trialing' && sub.current_period_end && <p className="text-sm text-muted">{sub.cancel_at_period_end ? t('Ends on {date}', { date: fmtDate(sub.current_period_end, tag) }) : t('Next payment {date}', { date: fmtDate(sub.current_period_end, tag) })}.</p>}
            {free.length > 0 && <p className="text-sm text-muted">{free.length > 1 ? t('{n} free Personal Coaching sessions to use.', { n: free.length }) : t('1 free Personal Coaching session to use.')} <Link href="/instructors" className="underline">{t('Choose an instructor')}</Link></p>}
            <div className="flex flex-wrap gap-2 pt-3">
              <form action={openBillingPortal}><FormButton className={`${buttonClass('secondary')} !min-h-[40px] !px-4 text-sm`}>{t('Card, invoices or cancel')}</FormButton></form>
              <Link href="/you/membership" className={`${buttonClass('quiet')} !min-h-[40px] !px-4 text-sm`}>{t('Membership details')}</Link>
            </div>
          </div>
        ) : (
          <div className="mt-2">
            <p className="text-sm text-muted">{m.entitlements.size ? t('You have access through a BAYSE code or your studio membership.') : t('You do not have a membership yet.')}</p>
            <Link href="/you/membership" className={`${buttonClass('secondary')} mt-3 !min-h-[40px] !px-4 text-sm`}>{m.entitlements.size ? t('Membership details') : t('See memberships')}</Link>
          </div>
        )}
      </Card>

      <Card>
        <p className="eyebrow mb-4">{t('Profile')}</p>
        <ProfileForm firstName={m.profile?.first_name ?? ''} displayName={m.profile?.display_name ?? ''} />
        <p className="mt-4 text-sm text-muted">{t('Signed in as {email}', { email: user.email ?? '' })}</p>
      </Card>
      <Card className="p-0">
        <ul className="divide-y divide-stone">
          {ROWS.map((r) => (
            <li key={r.href}><Link href={r.href} className="flex min-h-[56px] items-center justify-between px-5 hover:bg-stone/30">{t(r.label)}<span aria-hidden className="text-muted">›</span></Link></li>
          ))}
        </ul>
      </Card>
      <form action="/auth/sign-out" method="post"><FormButton className="w-full py-3 text-sm text-muted hover:text-ink">{t('Sign out')}</FormButton></form>
    </main>
  );
}
