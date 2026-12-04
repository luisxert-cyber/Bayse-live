import Link from 'next/link';
import { Card, buttonClass } from '@/components/ui';
import { pitchTitle } from '@/lib/live/membership-pitch';
import type { Upsell } from '@/lib/live/drop-in';
import { getI18n } from '@/lib/i18n/server';
import { DROP_IN_MINOR, STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { LIVE_CLASSES_PLANNED, ON_DEMAND_CLASSES } from '@/lib/site/offer';

/**
 * Shown to someone booking single live classes: what BAYSE Inner Circle adds and how the prices compare.
 * `upsell` comes from innerCircleUpsell, so members are never shown it and nobody is promised a second free trial.
 * Written in the member's language, with the sums in the currency they pay in (pounds, or euros in a euro language).
 */
export async function InnerCirclePitch({ upsell, when = 'before' }: { upsell: Upsell; when?: 'before' | 'after' }) {
  if (!upsell) return null;
  const { t, locale } = await getI18n();
  const cur = currencyForLocale(locale);
  const club = STANDARD_MINOR[cur].club['28_days'], one = DROP_IN_MINOR[cur];
  const singles = Math.floor(club / one);
  const fmt = (minor: number) => money(minor, cur, locale);
  const benefits = [
    t('Unlimited live classes: up to {n} a week', { n: LIVE_CLASSES_PLANNED }),
    t('{n} on-demand Pilates classes, any time', { n: ON_DEMAND_CLASSES }),
    t('Your personal plan and six programmes for your stage of life'),
    t('Nutrition, daily progress scores and the weekly league'),
    t('The workout builder and The BAYSE Club community'),
  ];
  return (
    <Card data-upsell data-membership-pitch>
      <p className="eyebrow">BAYSE Inner Circle</p>
      <h2 className="mt-1 text-lg font-semibold">{t(pitchTitle(when))}</h2>
      <p className="mt-2 text-sm">{t('{n} single classes come to {total}. Inner Circle is {price} every 28 days, with unlimited live classes.', { n: singles, total: fmt(singles * one), price: fmt(club) })}</p>
      <p className="mt-1 text-sm text-muted">{t('Take three live classes a week and each one works out at {price}.', { price: fmt(Math.round(club / 12)) })}</p>
      <ul className="mt-3 space-y-1 text-sm">
        {benefits.map((b) => <li key={b} className="flex gap-2"><span aria-hidden>✓</span><span>{b}</span></li>)}
      </ul>
      <p className="mt-3 text-xs text-muted">{t('A single class is one place in one class. None of this is included.')}</p>
      <Link href={upsell.href} className={`${buttonClass('solid', true)} mt-3`}>{t(upsell.cta)}</Link>
    </Card>
  );
}
