'use client';

import { useI18n } from '@/lib/i18n/client';

// Shown the moment a member taps a tab, while the next screen is fetched. The countdown bar and the bottom menu stay put.
export default function Loading() {
  const { t } = useI18n();
  return (
    <div className="page">
      <p className="sr-only" role="status">{t('Loading…')}</p>
      <div className="space-y-4 motion-safe:animate-pulse" aria-hidden="true">
        <div className="h-8 w-2/3 rounded-xl bg-stone/60" />
        <div className="h-40 rounded-card bg-stone/40" />
        <div className="h-24 rounded-card bg-stone/40" />
        <div className="h-24 rounded-card bg-stone/40" />
      </div>
    </div>
  );
}
