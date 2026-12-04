import Link from 'next/link';
import { buttonClass } from '@/components/ui';
import { TIERS, LIVE_CLASSES_UNLIMITED } from '@/lib/site/offer';
import { STANDARD_MINOR, currencyForLocale, money } from '@/lib/billing/currency';
import { getI18n } from '@/lib/i18n/server';

/** Shown when a member opens a part of BAYSE their plan does not include. Says what it is and where to add it. */
export async function UpgradeGate({ title, children }: { title: string; children: React.ReactNode }) {
  const { t, locale } = await getI18n();
  const cur = currencyForLocale(locale);
  return (
    <main className="page space-y-4">
      <h1 className="text-[30px] leading-none">{title}</h1>
      <div className="space-y-3 border border-stone p-5">
        <p className="eyebrow">{t('Not in your plan yet')}</p>
        <p className="text-muted">{children}</p>
        <div className="border border-ink p-4">
          <p className="font-bold uppercase">{t('It comes with BAYSE Inner Circle')}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            <li>{t(LIVE_CLASSES_UNLIMITED)}</li>
            <li>{t('Your personal plan and six programmes for your stage of life')}</li>
            <li>{t('Nutrition: recipes with videos, a weekly food plan and a food diary')}</li>
            <li>{t('Daily recovery, sleep and effort scores, levels and the weekly league')}</li>
          </ul>
          <p className="mt-3 text-sm text-muted">{t('{annual} a year or {price} every 28 days.', { annual: money(STANDARD_MINOR[cur].club.year, cur, locale), price: money(STANDARD_MINOR[cur].club['28_days'], cur, locale) })}{cur === 'gbp' ? ` ${t('BAYSE studio members pay {price} every 28 days.', { price: TIERS[1].studioPrice ?? '' })}` : ''}</p>
        </div>
        <Link href="/you/membership" className={buttonClass('solid')}>{t('Upgrade my membership')}</Link>
      </div>
    </main>
  );
}
