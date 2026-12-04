import { getI18n } from '@/lib/i18n/server';
import { EmptyState } from '@/components/ui';

/** Honest placeholder for a section that is planned but not built yet. */
export async function ComingSoon({ title, phase, children }: { title: string; phase: string; children: React.ReactNode }) {
  const { t } = await getI18n();
  return (
    <main className="page">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-6">
        <EmptyState title={t('Coming soon')}>
          {children} <span className="mt-2 block text-xs">{t('Planned in {phase}.', { phase })}</span>
        </EmptyState>
      </div>
    </main>
  );
}
