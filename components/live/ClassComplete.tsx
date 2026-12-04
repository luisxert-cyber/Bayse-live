'use client';
import { useState } from 'react';
import { Wordmark } from '@/components/ui/Wordmark';
import { shareText } from '@/lib/live/extras';
import { useI18n } from '@/lib/i18n/client';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { LIVE_CLASSES_PLANNED, ON_DEMAND_CLASSES } from '@/lib/site/offer';

/** What the member earned by coming, for the finish screen. Any part can be missing. */
export type ClassStats = { points: number | null; weekCount: number; total: number; level: { number: number; name: string } | null };

/** The screen after a class: "Class complete", a star rating, and the next live class. */
export function ClassComplete({ session, name, next, rejoinHref, stats = null, share = null, upsell = null }: {
  session: string; name: string; next: { name: string; when: string } | null; rejoinHref: string | null;
  stats?: ClassStats | null;
  /** The link that goes out with a share: the member's own refer-a-friend link when they have one. */
  share?: { url: string; referral: boolean } | null;
  /** After a single class bought on its own: the way into Inner Circle. */
  upsell?: { text: string; cta: string; href: string } | null;
}) {
  const { t, locale } = useI18n();
  // The Inner Circle sums, in the currency this member pays in.
  const cur = currencyForLocale(locale);
  const club = STANDARD_MINOR[cur].club['28_days'], one = DROP_IN_MINOR[cur];
  const singles = Math.floor(club / one);
  const fmt = (minor: number) => money(minor, cur, locale);
  const [stars, setStars] = useState(0);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [shared, setShared] = useState<'idle' | 'copied' | 'failed'>('idle');

  // The phone's own share sheet where there is one; otherwise the words and link are copied.
  async function shareClass() {
    if (!share) return;
    const text = shareText(name, t);
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title: 'The BAYSE Club', text, url: share.url }); return; }
      await navigator.clipboard.writeText(`${text} ${share.url}`);
      setShared('copied');
    } catch (e) {
      // Closing the share sheet without sharing is not a failure.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setShared('failed');
    }
  }

  const tiles = stats ? [
    stats.points ? { big: `+${stats.points}`, small: t('points') } : null,
    stats.weekCount > 0 ? { big: String(stats.weekCount), small: stats.weekCount === 1 ? t('live class this week') : t('live classes this week') } : null,
    stats.level ? { big: t('Level {n}', { n: stats.level.number }), small: stats.level.name } : stats.total > 0 ? { big: String(stats.total), small: stats.total === 1 ? t('live class so far') : t('live classes so far') } : null,
  ].filter((x): x is { big: string; small: string } => !!x) : [];

  async function rate(n: number) {
    if (state === 'saving') return;
    setStars(n);
    setState('saving');
    try {
      const res = await fetch('/api/live/rate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session, stars: n }), credentials: 'same-origin' });
      const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      setState(res.ok && json?.ok ? 'saved' : 'failed');
    } catch { setState('failed'); }
  }

  return (
    <main className="live-room flex min-h-dvh flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} data-live-room="complete">
      <div className="flex h-[56px] shrink-0 items-center border-b border-stone px-5"><Wordmark className="h-4 sm:h-5" /></div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-10 text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[rgb(var(--blush))]">{name}</p>
        <h1 className="mt-3 text-4xl leading-tight">{t('Class complete')}</h1>
        <p className="mt-3 text-muted">{stats && stats.total === 1 ? t('Your first live class, done. Well done for showing up.') : t('Well done for showing up today.')}</p>

        {tiles.length > 0 && (
          <ul className="mt-8 flex justify-center gap-3" data-class-stats>
            {tiles.map((tile) => (
              <li key={tile.small} className="min-w-0 flex-1 border border-stone px-2 py-4">
                <p className="text-2xl font-semibold leading-none text-[rgb(var(--blush))]">{tile.big}</p>
                <p className="mt-2 text-xs leading-snug text-muted">{tile.small}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10">
          <p className="text-sm font-semibold">{t('How was your class?')}</p>
          <div className="mt-3 flex justify-center gap-2" role="group" aria-label={t('Rate this class out of 5')}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => void rate(n)} aria-label={n === 1 ? t('1 star') : t('{n} stars', { n })} aria-pressed={stars === n}
                className={`flex h-12 w-12 items-center justify-center text-3xl leading-none ${n <= stars ? 'text-[rgb(var(--blush))]' : 'text-stone'}`} data-star={n}>★</button>
            ))}
          </div>
          <p className="mt-2 min-h-[1.25rem] text-xs text-muted" role="status">
            {state === 'saved' ? t('Thank you. Your rating is saved.') : state === 'failed' ? t('We could not save your rating. Try again in a moment.') : state === 'saving' ? t('Saving…') : ''}
          </p>
        </div>

        {upsell && (
          // After a single class: the way into Inner Circle (the free trial, for anyone who has not had one).
          <div className="mt-8 border border-stone p-5" data-upsell>
            <p className="text-lg font-semibold">{t(upsell.text)}</p>
            <p className="mt-1 text-sm text-muted">{t('{n} single classes come to {total}. Inner Circle is {price} every 28 days, with unlimited live classes.', { n: singles, total: fmt(singles * one), price: fmt(club) })} {t('Take three live classes a week and each one works out at {price}.', { price: fmt(Math.round(club / 12)) })}</p>
            <ul className="mt-3 space-y-1 text-sm" data-membership-pitch>
              {[t('Unlimited live classes: up to {n} a week', { n: LIVE_CLASSES_PLANNED }), t('{n} on-demand Pilates classes, any time', { n: ON_DEMAND_CLASSES }), t('Your personal plan and six programmes for your stage of life'), t('Nutrition, daily progress scores and the weekly league'), t('The workout builder and The BAYSE Club community')].map((b) => <li key={b} className="flex gap-2"><span aria-hidden>✓</span><span>{b}</span></li>)}
            </ul>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href={upsell.href} className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center bg-[rgb(var(--blush))] px-6 text-sm font-bold uppercase tracking-[0.04em] text-[rgb(var(--bg))]">{t(upsell.cta)}</a>
          </div>
        )}

        {share && (
          <div className="mt-8" data-class-share>
            {/* The card is made to be screenshotted too. */}
            <div className="border border-[rgb(var(--blush))] px-5 py-6" style={{ backgroundImage: 'radial-gradient(120% 90% at 50% 0%, rgb(var(--blush) / 0.16), transparent 70%)' }}>
              <Wordmark className="mx-auto h-4" />
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[rgb(var(--blush))]">{t('I just finished')}</p>
              <p className="mt-1 text-2xl font-semibold leading-tight">{name}</p>
              <p className="mt-2 text-xs text-muted">{t('Live with The BAYSE Club')}</p>
            </div>
            <button type="button" onClick={() => void shareClass()} className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center border border-stone px-6 text-sm font-bold uppercase tracking-[0.04em]" data-share-class>{t('Share your class')}</button>
            <p className="mt-2 min-h-[1.25rem] text-xs text-muted" role="status">
              {shared === 'copied' ? t('Copied. Paste it anywhere.') : shared === 'failed' ? t('That did not share. Try again in a moment.') : share.referral ? t('Your link gives a friend 7 days free. When they join, you get a free week.') : ''}
            </p>
          </div>
        )}

        <div className="mt-8 border-t border-stone pt-6">
          {next ? (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('Next live class')}</p>
              <p className="mt-1 text-lg font-semibold">{next.name}</p>
              <p className="text-sm text-muted">{next.when}</p>
            </>
          ) : <p className="text-sm text-muted">{t('See what is coming up on the timetable.')}</p>}
          {/* Plain links: a full page load back into the member app. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/live" className={`mt-4 inline-flex min-h-[52px] w-full items-center justify-center px-6 text-sm font-bold uppercase tracking-[0.04em] ${upsell ? 'border border-stone' : 'bg-[rgb(var(--blush))] text-[rgb(var(--bg))]'}`}>{next ? t('Book your next class') : t('See live classes')}</a>
          {rejoinHref && <a href={rejoinHref} className="mt-3 inline-block px-2 py-2 text-sm text-muted underline">{t('Left by mistake? Go back into class')}</a>}
        </div>
      </div>
    </main>
  );
}
