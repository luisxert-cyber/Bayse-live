'use client';
import { useI18n } from '@/lib/i18n/client';
import { tx } from '@/lib/i18n/translate';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from '@/components/ui/cx';

const TABS = [
  { href: '/today', label: tx('Today'), icon: 'M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z' },
  { href: '/train', label: tx('Train'), icon: 'M8 5v14l11-7z' },
  { href: '/live', label: tx('Live'), icon: 'M15 10l5-3v10l-5-3M4 6h11v12H4z' },
  { href: '/nourish', label: tx('Nutrition'), icon: 'M7 3v8a3 3 0 006 0V3M10 3v18M17 3c-1.5 2-2 4-2 7h4V3zm2 7v11' },
  { href: '/you/progress', label: tx('Progress'), icon: 'M12 3a9 9 0 109 9M12 7a5 5 0 105 5M12 12l7-7' },
  { href: '/community', label: tx('Community'), icon: 'M8 11a3 3 0 100-6 3 3 0 000 6zm8 0a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5m2-5c3 0 6 2 6 5' },
  { href: '/you', label: tx('You'), icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6' },
];

export function BottomNav() {
  const path = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t('Main')} className="fixed inset-x-0 bottom-0 z-30 border-t border-stone bg-surface/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <ul className="mx-auto grid max-w-xl grid-cols-7 md:max-w-3xl lg:max-w-5xl">
        {TABS.map((tab) => {
          const active = (path === tab.href || path.startsWith(tab.href + '/')) && !(tab.href === '/you' && path.startsWith('/you/progress'));
          return (
            <li key={tab.href}>
              <Link href={tab.href} aria-current={active ? 'page' : undefined} className={cx('flex min-h-[56px] flex-col items-center justify-center gap-1 text-[9.5px] min-[400px]:text-[10.5px] md:text-xs', active ? 'text-ink' : 'text-muted hover:text-ink')}>
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={tab.icon} /></svg>
                {t(tab.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
