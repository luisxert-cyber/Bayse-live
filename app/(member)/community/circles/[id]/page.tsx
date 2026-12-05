import { FormButton } from '@/components/ui/FormButton';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus, loadFeed, namesFor } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { Composer, Feed } from '@/components/community/Feed';
import { joinCircle, leaveCircle } from '../../actions';
import { getI18n } from '@/lib/i18n/server';
import { circleQuery, communityHref } from '@/lib/community/navigation';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Circle') };
}
export const dynamic = 'force-dynamic';

type Info = { id: string; kind: string; name: string; description: string | null; max_members: number; member_count: number; is_member: boolean; is_host: boolean };

export default async function CirclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string; q?: string }> }) {
  const { t } = await getI18n();
  const { id } = await params;
  const user = await requireUser(`/community/circles/${id}`);
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc('group_info', { g: id });
  const info = ((data ?? []) as Info[])[0];
  if (!info || info.kind !== 'circle') notFound();
  const q = circleQuery(sp.q);
  const back = communityHref(`/community/circles/${id}`, { q });
  const returnLink = { href: communityHref('/community/circles', { q }), label: q ? t('← Back to Circles') : t('← All Circles') };
  const full = info.member_count >= info.max_members;
  let members: { name: string; host: boolean }[] = [];
  let posts: Awaited<ReturnType<typeof loadFeed>> = [];
  if (info.is_member) {
    const { data: rows } = await supabase.from('group_members').select('user_id, role').eq('group_id', id);
    const names = await namesFor((rows ?? []).map((r) => r.user_id as string));
    members = (rows ?? []).filter((r) => r.user_id === user.id || names.has(r.user_id)).map((r) => ({ name: r.user_id === user.id ? 'You' : names.get(r.user_id)!, host: r.role === 'host' }));
    posts = await loadFeed(id, user.id);
  }
  return (
    <CommunityShell active="/community/circles" title={info.name} intro={info.description ?? undefined} returnLink={returnLink} e={sp.e} ok={sp.ok}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-stone bg-surface p-4">
        <p className="text-sm">{t('{n} of {max} members', { n: info.member_count, max: info.max_members })}{info.is_host ? ` · ${t('you host this Circle')}` : ''}</p>
        <div className="flex flex-wrap gap-2">
          {info.is_member ? (
            <>
              <a href="#circle-feed" className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-bold text-bg">{t('The feed')}</a>
              {!info.is_host && <form action={leaveCircle}><input type="hidden" name="group_id" value={id} /><input type="hidden" name="back" value={back} /><FormButton className="min-h-11 rounded-full border border-stone px-4 py-2 text-sm">{t('Leave Circle')}</FormButton></form>}
            </>
          ) : full ? <span className="text-sm text-muted">{t('Full')}</span> : <form action={joinCircle}><input type="hidden" name="group_id" value={id} /><input type="hidden" name="back" value={back} /><FormButton className="min-h-11 rounded-full bg-ink px-4 py-2 text-sm font-bold text-bg">{t('Join Circle')}</FormButton></form>}
        </div>
      </div>
      {info.is_member ? (
        <section id="circle-feed" aria-labelledby="circle-feed-title" className="scroll-mt-24 space-y-3">
          <h2 id="circle-feed-title" className="text-sm font-bold uppercase tracking-[0.1em]">{t('The feed')}</h2>
          <p className="text-sm text-muted">{t('Members: {names}', { names: members.map((m) => `${m.name}${m.host ? ` (${t('host')})` : ''}`).join(', ') })}</p>
          <Composer groupId={id} back={back} placeholder={t('Introduce yourself, share a win or plan a class together')} />
          <Feed posts={posts} back={back} />
        </section>
      ) : !full && <p className="text-muted">{t('Join to see who’s in it and read the Circle’s posts.')}</p>}
    </CommunityShell>
  );
}
