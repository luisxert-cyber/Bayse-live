import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { communityStatus } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { NewActivityForm } from '@/components/community/NewActivityForm';
import { TEMPLATES } from '@/lib/community/clubs';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Start an activity') };
}
export const dynamic = 'force-dynamic';

export default async function NewActivity({ searchParams }: { searchParams: Promise<{ e?: string; t?: string }> }) {
  const { t } = await getI18n();
  await requireUser('/community/clubs/new');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const tpl = TEMPLATES.find((x) => x.key === sp.t);
  return (
    <CommunityShell active="/community/clubs" title={t('Start an activity')} intro={t('Members arrange their own courts and share any costs directly. BAYSE provides the platform.')} e={sp.e}>
      <Link href="/community/clubs" className="text-sm text-muted hover:text-ink">{t('← All activities')}</Link>
      <NewActivityForm t={tpl ? { ...tpl, title: t(tpl.title), description: t(tpl.description) } : undefined} />
    </CommunityShell>
  );
}
