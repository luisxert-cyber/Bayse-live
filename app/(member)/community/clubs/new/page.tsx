import { requireUser } from '@/lib/auth/session';
import { communityStatus } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { NewActivityForm } from '@/components/community/NewActivityForm';
import { CLUB, TEMPLATES } from '@/lib/community/clubs';
import { getI18n } from '@/lib/i18n/server';
import { clubKind, communityHref } from '@/lib/community/navigation';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Start an activity') };
}
export const dynamic = 'force-dynamic';

export default async function NewActivity({ searchParams }: { searchParams: Promise<{ e?: string; t?: string; kind?: string }> }) {
  const { t } = await getI18n();
  await requireUser('/community/clubs/new');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const tpl = TEMPLATES.find((x) => x.key === sp.t);
  const kind = clubKind(sp.kind);
  const returnLink = { href: communityHref('/community/clubs', { kind }), label: kind ? `← ${t(CLUB[kind].label)}` : t('← All activities') };
  const back = communityHref('/community/clubs/new', { kind, t: tpl?.key ?? null });
  return (
    <CommunityShell active="/community/clubs" title={t('Start an activity')} intro={t('Members arrange their own courts and share any costs directly. BAYSE provides the platform.')} returnLink={returnLink} e={sp.e}>
      <NewActivityForm back={back} initialKind={kind ?? 'walk'} t={tpl ? { ...tpl, title: t(tpl.title), description: t(tpl.description) } : undefined} />
    </CommunityShell>
  );
}
