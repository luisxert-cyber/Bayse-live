import Link from 'next/link';
import { SiteHeader } from '@/components/site/SiteHeader';
import { getI18n } from '@/lib/i18n/server';

// Sign-up lives inside the website: same header and menu, so it never feels like leaving BAYSE.
export default async function StartLayout({ children }: { children: React.ReactNode }) {
  const { t, l } = await getI18n();
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-4 pb-4 pt-3 sm:px-6 sm:pb-10">
        <Link href={l('/')} data-back-to-site className="text-sm text-muted hover:text-ink">← {t('Back to site')}</Link>
        {children}
      </main>
    </div>
  );
}
