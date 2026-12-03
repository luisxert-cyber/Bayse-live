import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { getI18n } from '@/lib/i18n/server';
import { LanguageSwitcher } from './LanguageSwitcher';

export async function SiteFooter() {
  const { t, l } = await getI18n();
  return (
    <footer className="border-t border-stone">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 text-sm text-muted sm:grid-cols-3 sm:px-6">
        <div>
          <Wordmark className="h-5" />
          <p className="mt-3 max-w-xs">{t('Your programme. Your coach. Your people. From the team behind BAYSE Reformer Pilates studios.')}</p>
          <LanguageSwitcher className="mt-5" />
        </div>
        <div className="space-y-2">
          <p className="eyebrow">BAYSE</p>
          <Link href={l('/features')} className="block hover:text-ink">{t('Features')}</Link>
          <Link href={l('/benefits')} className="block hover:text-ink">{t('Benefits')}</Link>
          <Link href={l('/who-its-for')} className="block hover:text-ink">{t('Who it’s for')}</Link>
          <Link href={l('/free-trial')} className="block hover:text-ink">{t('7-day free trial')}</Link>
          <Link href={l('/live-classes')} className="block hover:text-ink">{t('Live classes')}</Link>
          <Link href={l('/classes')} className="block hover:text-ink">{t('On-demand classes')}</Link>
          <Link href={l('/reformer')} className="block hover:text-ink">{t('Reformer at home')}</Link>
          <Link href={l('/programmes')} className="block hover:text-ink">{t('Programmes')}</Link>
          <Link href={l('/instructors')} className="block hover:text-ink">{t('Instructors and 1-to-1s')}</Link>
          <Link href={l('/the-community')} className="block hover:text-ink">{t('Community')}</Link>
          <Link href={l('/blog')} className="block hover:text-ink">{t('Blog')}</Link>
          <Link href={l('/faq')} className="block hover:text-ink">{t('Questions')}</Link>
          <Link href={l('/pricing')} className="block hover:text-ink">{t('Pricing')}</Link>
          <Link href={l('/start/welcome')} className="block hover:text-ink">{t('Build my plan')}</Link>
          <Link href={l('/#studios')} className="block hover:text-ink">{t('Find your local studio')}</Link>
          <a href="https://www.baysereformerpilates.com" className="block hover:text-ink">{t('Our studios')}</a>
        </div>
        <div className="space-y-2">
          <p className="eyebrow">{t('Your data')}</p>
          <Link href={l('/privacy')} className="block hover:text-ink">{t('Privacy')}</Link>
          <Link href={l('/terms')} className="block hover:text-ink">{t('Terms')}</Link>
          <Link href={l('/community-guidelines')} className="block hover:text-ink">{t('Community guidelines')}</Link>
          <Link href={l('/staff')} className="block hover:text-ink">{t('Staff sign in')}</Link>
        </div>
      </div>
    </footer>
  );
}
