import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { MoveLibrary } from '@/components/workout/MoveLibrary';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Move library') };
}

export default async function Moves() {
  const { t } = await getI18n();
  await requireUser('/train/moves');
  return (
    <main className="page space-y-4">
      <Link href="/train" className="text-sm text-muted hover:text-ink">{t('← Train')}</Link>
      <div>
        <h1 className="text-[30px] leading-none">{t('Move library')}</h1>
        <p className="mt-2 text-muted">{t('Every move your BAYSE instructor teaches, with cues and an easier option. Tap one to see it.')}</p>
      </div>
      <MoveLibrary />
    </main>
  );
}
