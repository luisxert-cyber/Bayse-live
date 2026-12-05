import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { hasAccount } from '@/lib/auth/account';
import { requireHealthCheck } from '@/lib/health/gate';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStripe } from '@/lib/billing/stripe';
import { stripePublishableKey } from '@/lib/env';
import { loadBilling } from '@/lib/billing/trial';
import { Card, Notice, buttonClass } from '@/components/ui';
import { EmbeddedCheckout } from '@/components/billing/EmbeddedCheckout';
import { AutoRefresh } from '@/components/live/AutoRefresh';
import { InnerCirclePitch } from '@/components/live/InnerCirclePitch';
import { liveSessionPath, parseSessionId, roomPath } from '@/lib/live/session';
import { CalendarLink } from '@/components/live/CalendarLink';
import { settleClassCheckout } from '@/lib/live/drop-in-server';
import { BLOCK_TEXT, bookPath, innerCircleUpsell, type Block, type CheckoutLike } from '@/lib/live/drop-in';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { getI18n } from '@/lib/i18n/server';
import { bookClass } from '../../actions';
import { HTML_LANG } from '@/lib/i18n/config';
import { rich } from '@/lib/i18n/rich';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Book a live class'), robots: { index: false, follow: false } };
}
export const dynamic = 'force-dynamic';

// One live class, bought on its own: choose it, pay £9.99 in the app, and it appears in My bookings.
// The page always works out where this buyer stands from the server's own records (and, for a checkout that
// has just finished, from Stripe), so a refresh, a second tab or coming back later all land in the right place:
// already booked, payment being confirmed, booking closed, or ready to pay.

type Slot = { class_id: string; class_date: string; starts_at: string; name: string; minutes: number; starts_ts: string; mine: boolean; state: 'upcoming' | 'open' | 'finished' | 'cancelled' };
type Purchase = { id: string; status: string; stripe_checkout_id: string | null; note: string | null };

const whenText = (ts: string, tag = 'en-GB') => new Intl.DateTimeFormat(tag, { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: tag === 'en-GB' }).format(new Date(ts));

export default async function BookClass({ params, searchParams }: { params: Promise<{ session: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { session: raw } = await params;
  const sp = await searchParams;
  const path = bookPath(raw);
  const user = await requireUser(path);
  // £9.99, or €11.99 for someone using the Club in a euro language (the server charges the same).
  const { t, locale } = await getI18n();
  const currency = currencyForLocale(locale);
  const fmt = (minor: number) => money(minor, currency, locale);
  const classPrice = fmt(DROP_IN_MINOR[currency]), innerCircle = STANDARD_MINOR[currency].club['28_days'];
  const classesForOne = Math.floor(innerCircle / DROP_IN_MINOR[currency]);
  const maths = t('{n} single classes come to {total}. Inner Circle is {price} every 28 days, with unlimited live classes.', { n: classesForOne, total: fmt(classesForOne * DROP_IN_MINOR[currency]), price: fmt(innerCircle) });
  if (!hasAccount(user)) redirect('/start/account');
  const session = parseSessionId(raw);
  if (!session) redirect('/live');
  // The same health check and agreement every class and booking needs.
  await requireHealthCheck(path);

  const supabase = await createClient();
  const load = () => supabase.from('live_class_purchases').select('id, status, stripe_checkout_id, note')
    .eq('user_id', user.id).eq('class_id', session.classId).eq('class_date', session.date).order('created_at', { ascending: false }).limit(1);
  const [{ data: schedule }, { data: entitled }, first, { data: cls }, { data: teaching }, billing, { data: onSale }] = await Promise.all([
    supabase.rpc('live_schedule', { p_days: 14 }),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    load(),
    supabase.from('live_classes').select('name, minutes, level, class_type').eq('id', session.classId).maybeSingle(),
    supabase.from('live_class_instructors').select('lead, instructors(display_name)').eq('class_id', session.classId),
    loadBilling(supabase, user.id),
    supabase.rpc('single_class_on_sale'),
  ]);
  const slot = ((schedule ?? []) as Slot[]).find((s) => s.class_id === session.classId && s.class_date === session.date);
  let purchase = ((first.data ?? [])[0] ?? null) as Purchase | null;

  // A checkout that has been through Stripe but is not recorded yet (the webhook can be a moment behind): ask
  // Stripe and record it now. The same database function the webhook uses, so doing it twice changes nothing.
  let confirming = false;
  if (purchase?.status === 'pending' && purchase.stripe_checkout_id) {
    try {
      const checkout = await (await getStripe()).checkout.sessions.retrieve(purchase.stripe_checkout_id);
      if (checkout.client_reference_id === user.id && checkout.status !== 'open') {
        const result = await settleClassCheckout(createAdminClient(), checkout as unknown as CheckoutLike);
        confirming = result === 'confirming';
        purchase = (((await load()).data ?? [])[0] ?? purchase) as Purchase;
      }
    } catch (e) {
      console.error('[class] could not check a checkout:', e instanceof Error ? e.message : e);
    }
  }

  type Teaching = { lead: boolean; instructors: { display_name: string } | null };
  const lead = ((teaching ?? []) as unknown as Teaching[]).filter((x) => x.instructors).sort((a, b) => Number(b.lead) - Number(a.lead))[0]?.instructors?.display_name ?? null;
  const name = slot?.name ?? (cls?.name as string | undefined) ?? t('Live class');
  const minutes = slot?.minutes ?? (cls?.minutes as number | undefined) ?? 40;
  const included = entitled === true;
  const paid = purchase?.status === 'paid';
  const block: Block | null = !slot ? 'not_running' : slot.state === 'cancelled' ? 'not_running' : slot.state === 'finished' ? 'finished' : onSale !== true && !included ? 'not_on_sale' : null;
  const publishableKey = stripePublishableKey();
  const upsell = innerCircleUpsell({ subscribed: billing.subscribed, hadMembership: billing.hadMembership, hasLiveAccess: included });

  const summary = (
    <Card data-class-summary>
      <p className="eyebrow">{t('Live class')}{cls?.level ? ` · ${t(cls.level as string)}` : ''}</p>
      <h2 className="mt-1 text-lg font-semibold">{name}</h2>
      <p className="mt-1 text-sm">{slot ? whenText(slot.starts_ts, HTML_LANG[locale]) : session.date} <span className="text-muted">· {t('UK time')} · {t('{n} minutes', { n: minutes })}</span></p>
      <p className="mt-1 text-sm text-muted">{lead ? t('With {name}', { name: lead }) : t('With a BAYSE instructor')} · {t('live online, here in The BAYSE Club')}</p>
    </Card>
  );

  return (
    <main className="page space-y-5">
      <Link href="/live" className="text-sm text-muted hover:text-ink">{t('← Live classes')}</Link>
      <h1 className="text-xl font-semibold">{paid ? t('You are booked') : t('Book this live class')}</h1>
      {summary}

      {paid ? (
        <>
          <Notice tone="success" title={t('Your place is booked and paid')}>
            {slot?.state === 'finished' ? t('This class has finished. Thank you for joining us.')
              : slot?.state === 'cancelled' ? t('This class has been cancelled. We will refund you in full.')
              : slot?.state === 'open' ? t('The room is open. Tap Join live class.')
              : t('Come back here, or to Live → My bookings, from 15 minutes before the start and tap Join live class.')}
          </Notice>
          {/* A plain link, so the room always starts from a full page load. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          {slot?.state === 'open' && <a href={roomPath(session.classId, session.date)} data-join-live className={buttonClass('solid', true)}>{t('Join live class')}</a>}
          {slot?.mine && (slot.state === 'upcoming' || slot.state === 'open') && <CalendarLink classId={session.classId} date={session.date} label={t('Add to calendar')} />}
          <Link href="/live#bookings" className={buttonClass('secondary', true)}>{t('My bookings')}</Link>
          {/* Booked on its own: what Inner Circle adds, before the class and again once it has finished. */}
          {slot?.state !== 'cancelled' && <InnerCirclePitch upsell={upsell} when={slot?.state === 'finished' ? 'after' : 'before'} />}
          <p className="text-xs text-muted">{t('This booking is one place in this class. It does not include other classes or the rest of The BAYSE Club. Need to change it? Contact us before the class starts.')}</p>
        </>
      ) : purchase?.status === 'refund_due' || purchase?.status === 'refunded' ? (
        <Notice tone="warning" title={purchase.status === 'refunded' ? t('This payment has been refunded') : t('Your payment will be refunded')}>
          {purchase.status === 'refunded' ? t('Your booking for this class was cancelled and the payment refunded.') : t('Your payment arrived, but a place in this class could not be given (the class was no longer available). You will be refunded in full and do not need to do anything.')}
        </Notice>
      ) : confirming ? (
        <>
          <div data-confirming><Notice title={t('Confirming your payment')}>{t('Your payment is being confirmed. This page updates by itself, and your place is booked as soon as it is. You do not need to pay again.')}</Notice></div>
          <AutoRefresh />
        </>
      ) : included ? (
        <>
          <Notice tone="success" title={t('Included in your membership')}>{t('Live classes are part of your membership, so there is nothing to pay for this class.')}</Notice>
          {block ? <Notice tone="warning" title={t(BLOCK_TEXT[block].title)}>{t(BLOCK_TEXT[block].body)}</Notice>
            : slot?.mine ? <Link href={liveSessionPath(session.classId, session.date)} className={buttonClass('secondary', true)}>{t('You are booked · My bookings')}</Link>
            : <form action={bookClass}><input type="hidden" name="class_id" value={session.classId} /><input type="hidden" name="class_date" value={session.date} /><FormButton className={buttonClass('solid', true)}>{t('Book my place')}</FormButton></form>}
        </>
      ) : block ? (
        <>
          <div data-class-closed={block}><Notice tone="warning" title={t(BLOCK_TEXT[block].title)}>{t(BLOCK_TEXT[block].body)}</Notice></div>
          <Link href="/live" className={buttonClass('primary', true)}>{t('See other live classes')}</Link>
        </>
      ) : (
        <>
          <Card>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{t('One place in this class')}</p>
              <p className="text-sm"><span className="font-serif text-xl">{classPrice}</span> <span className="text-muted">{t('once')}</span></p>
            </div>
            <p className="mt-2 text-sm text-muted">{rich(t('<b>{price} is taken today</b>, once. It is not a membership and nothing renews. It buys your place in this class only.', { price: classPrice }))}</p>
            {upsell && <p className="mt-2 border-t border-stone pt-2 text-sm" data-pitch-maths>{maths} <Link href={upsell.href} className="font-bold underline">{t(upsell.cta)}</Link></p>}
          </Card>
          {sp.checkout === 'open' && <Notice title={t('Payment not finished')}>{t('Nothing was charged. You can carry on below.')}</Notice>}
          {publishableKey ? (
            <>
              <p className="text-sm font-bold uppercase tracking-[0.06em]">{t('Book this live class · {price}', { price: classPrice })}</p>
              <EmbeddedCheckout classSession={raw} publishableKey={publishableKey} />
              <p className="text-xs text-muted">{t('Pay with Apple Pay, Google Pay or a card. Payments are handled securely by Stripe; BAYSE never sees your card number. Your place is booked as soon as your payment is confirmed.')}</p>
            </>
          ) : (
            <Notice tone="warning" title={t('Payments are being switched on')}>{t('This class cannot be bought just yet. Please check back shortly.')}</Notice>
          )}
          <InnerCirclePitch upsell={upsell} />
          {upsell && !billing.hadMembership && <p className="text-xs text-muted">{t('Booking a single class does not use your free trial.')}</p>}
        </>
      )}
    </main>
  );
}
