import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus, loadFeed, loadPins, communityPulse } from '@/lib/community/data';
import { CommunityHero } from '@/components/community/Hero';
import { CommunityShell, Gate, TABS } from '@/components/community/Shell';
import { Composer, Feed, Pins } from '@/components/community/Feed';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Community') };
}
export const dynamic = 'force-dynamic';

const LABEL: Record<string, string> = { 'bayse-global': 'Everyone' };

export default async function Community({ searchParams }: { searchParams: Promise<{ g?: string; e?: string; ok?: string }> }) {
  const { t } = await getI18n();
  const user = await requireUser('/community');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const supabase = await createClient();
  await supabase.rpc('join_default_groups');
  const { data: groups } = await supabase.from('groups').select('id, slug, name, kind, description')
    .in('kind', ['global', 'topic']).eq('archived', false).order('kind').order('name');
  const list = groups ?? [];
  const current = list.find((g) => g.slug === sp.g) ?? list.find((g) => g.kind === 'global') ?? list[0];
  const back = `/community${current ? `?g=${current.slug}` : ''}`;
  const [posts, pins, pulse] = await Promise.all([current ? loadFeed(current.id, user.id) : [], current ? loadPins(current.id) : [], communityPulse()]);
  return (
    <CommunityShell active="/community" title={t('Community')} intro={t('Wins, questions, recipes and encouragement from BAYSE members.')} e={sp.e} ok={sp.ok}>
      <CommunityHero circles={pulse.circles} upcoming={pulse.upcoming} />
      <section className="space-y-2">
        <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('What’s where')}</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {TABS.filter(([href]) => href !== '/community' && href !== '/community/settings').map(([href, label, about]) => (
            <li key={href}><Link href={href} className="block h-full border border-stone bg-surface p-3 hover:border-ink"><span className="block font-bold">{label} →</span><span className="mt-0.5 block text-sm text-muted">{about}</span></Link></li>
          ))}
          <li><Link href="/you/progress#league" className="block h-full border border-stone bg-surface p-3 hover:border-ink"><span className="block font-bold">{t('Weekly league →')}</span><span className="mt-0.5 block text-sm text-muted">{t('Friendly ranking of who has moved most this week. Resets every Monday.')}</span></Link></li>
        </ul>
      </section>
      <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('The feed')}</h2>
      <div className="flex flex-wrap gap-2">
        {list.map((g) => (
          <Link key={g.id} href={`/community?g=${g.slug}`} aria-current={g.id === current?.id ? 'true' : undefined}
            className="rounded-full border border-stone bg-surface px-3.5 py-1.5 text-sm aria-[current=true]:border-ink aria-[current=true]:font-bold">{LABEL[g.slug] ?? g.name}</Link>
        ))}
      </div>
      {current ? (
        <>
          {current.description && <p className="text-sm text-muted">{current.description}</p>}
          <Pins pins={pins} />
          <Composer groupId={current.id} back={back} placeholder={current.kind === 'global' ? t('Share a win, ask a question or say hello') : t('Post in {name}', { name: current.name })} />
          <Feed posts={posts} back={back} />
        </>
      ) : <p className="text-muted">{t('The community feed is being set up.')}</p>}
      <p className="text-xs text-muted">{t('Adults only. Be kind, keep it public-place only when meeting up, and never share someone else’s health details.')} <Link href="/community-guidelines" className="underline">{t('Community guidelines')}</Link></p>
    </CommunityShell>
  );
}
