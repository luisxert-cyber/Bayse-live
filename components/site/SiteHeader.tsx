import Link from 'next/link';
import { Wordmark } from '@/components/ui';
import { SiteMenu } from './SiteMenu';
import { getI18n } from '@/lib/i18n/server';

// Studio-brand header: BAYSE logo, the free-trial button and a full-screen menu.
// The first three are the main pages and show larger in the menu.
const MAIN_PAGES = 3;

export async function SiteHeader({ signedIn = false }: { signedIn?: boolean }) {
  const { t, l } = await getI18n();
  const menu = [
    [l('/pricing'), t('Pricing')],
    [l('/features'), t('Features')],
    [l('/the-community'), t('Community')],
    [l('/who-its-for'), t('Who it’s for')],
    [l('/free-trial'), t('7-day free trial')],
    [l('/live-classes'), t('Live classes')],
    [l('/classes'), t('On-demand classes')],
    [l('/programmes'), t('Programmes')],
    [l('/instructors'), t('Instructors and 1-to-1s')],
    [l('/reformer'), t('Reformer at home')],
    [l('/benefits'), t('Benefits')],
    [l('/blog'), t('Blog')],
    [l('/faq'), t('Questions')],
    [l('/#studios'), t('Find your local studio')],
  ] as const;
  return (
    <header className="sticky top-0 z-20 border-b border-stone bg-bg/95 backdrop-blur" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-20 sm:px-6">
        <Link href={l('/')} aria-label={t('BAYSE home')} className="shrink-0"><Wordmark className="h-7 sm:h-8" /></Link>
        <div className="flex items-center gap-2 pr-12 sm:gap-3">
          {signedIn ? (
            <Link href="/today" className="inline-flex min-h-[38px] items-center bg-white px-4 text-[12px] font-bold uppercase tracking-[0.02em] text-black hover:opacity-90 sm:text-[13px]">{t('My BAYSE')}</Link>
          ) : (
            <>
              <Link href="/sign-in" className="inline-flex min-h-[38px] items-center border border-white px-3.5 text-[12px] font-bold uppercase tracking-[0.02em] hover:bg-white hover:text-black sm:px-5 sm:text-[13px]">{t('Log in')}</Link>
              <Link href="/start/welcome" className="inline-flex min-h-[38px] items-center bg-white px-3.5 text-[12px] font-bold uppercase tracking-[0.02em] text-black hover:opacity-90 sm:px-5 sm:text-[13px]">{t('Free trial')}</Link>
            </>
          )}
        </div>
        <SiteMenu items={menu} primary={MAIN_PAGES} signedIn={signedIn} />
      </div>
    </header>
  );
}
