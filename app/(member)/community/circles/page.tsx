import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { createCircle, joinCircle } from '../actions';
import { getI18n } from '@/lib/i18n/server';
import { buttonClass } from '@/components/ui';
import { findCircles } from '@/lib/community/discovery';
import { circleQuery, communityHref } from '@/lib/community/navigation';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Circles') };
}
export const dynamic = 'force-dynamic';

type Circle = { id: string; name: string; description: string | null; max_members: number; member_count: number; is_member: boolean; official: boolean };

export default async function Circles({ searchParams }: { searchParams: Promise<{ e?: string; q?: string }> }) {
  const { t } = await getI18n();
  await requireUser('/community/circles');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_circles');
  const circles = (data ?? []) as Circle[];
  const query = circleQuery(sp.q);
  const mine = circles.filter((c) => c.is_member);
  const discovered = findCircles(circles.filter((c) => !c.is_member), query);
  const Row = ({ c }: { c: Circle }) => {
    const detail = communityHref(`/community/circles/${c.id}`, { q: query });
    return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-stone bg-surface p-4">
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]"><Link href={detail} className="underline underline-offset-4">{c.name}</Link>{c.official && <span className="ml-2 rounded-full border border-ink px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide">{t('BAYSE Circle')}</span>}</p>
        {c.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{c.description}</p>}
        <p className="mt-1 text-xs text-muted">{c.member_count ? t('{n} of {max} members', { n: c.member_count, max: c.max_members }) : t('Open · up to {max} members · be one of the first', { max: c.max_members })}</p>
      </div>
      {c.is_member
        ? <Link href={communityHref(detail, {}, 'circle-feed')} className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-ink px-4 text-sm font-bold text-bg">{t('The feed')}</Link>
        : c.member_count >= c.max_members
          ? <span className="shrink-0 text-sm text-muted">{t('Full')}</span>
          : <form action={joinCircle}><input type="hidden" name="group_id" value={c.id} /><input type="hidden" name="back" value={detail} /><FormButton className="min-h-11 shrink-0 rounded-full border border-ink px-4 py-2 text-sm font-bold">{t('Join')}</FormButton></form>}
    </li>
    );
  };
  return (
    <CommunityShell active="/community/circles" title={t('Circles')} intro={t('Small groups who train at similar times, share wins and keep each other going.')} e={sp.e ?? (error ? t('Something went wrong. Please try again.') : undefined)}>
      {mine.length > 0 && <section className="space-y-2"><h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Your Circles')}</h2><ul className="grid gap-2 lg:grid-cols-2">{mine.map((c) => <Row key={c.id} c={c} />)}</ul></section>}
      {!error && <section aria-labelledby="find-circle" className="space-y-3">
        <h2 id="find-circle" className="text-sm font-bold uppercase tracking-[0.1em]">{t('Find a Circle')}</h2>
        {(discovered.length > 0 || query) && (
          <form action="/community/circles" method="get" className="flex items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">{t('Search Circles')}</span>
              <input type="search" name="q" maxLength={80} defaultValue={query} placeholder={t('Search Circles')} className="min-h-11 w-full rounded-[10px] border border-stone bg-bg px-3 text-base" />
            </label>
            <button type="submit" className={`${buttonClass('secondary')} !px-3`}>{t('Search')}</button>
          </form>
        )}
        {query && <Link href="/community/circles" className="inline-flex min-h-11 items-center text-sm underline">{t('Clear filters')}</Link>}
        {discovered.length ? <ul className="grid gap-2 lg:grid-cols-2">{discovered.map((c) => <Row key={c.id} c={c} />)}</ul>
          : <p className="rounded-card border border-dashed border-stone px-4 py-6 text-center text-muted">{query ? t('No Circles match your search.') : mine.length ? t('You’ve joined every Circle listed here.') : t('No open Circles yet. Start the first one.')}</p>}
      </section>}
      <details className="rounded-card border border-stone bg-surface p-4" open={!!sp.e || (!error && !circles.length)}>
        <summary className="cursor-pointer font-semibold">{t('Start a Circle')}</summary>
        <form action={createCircle} className="mt-3 space-y-3">
          <input type="hidden" name="back" value={communityHref('/community/circles', { q: query })} />
          <label className="grid gap-1 text-sm"><span className="font-semibold">{t('Name')}</span>
            <input name="name" required minLength={2} maxLength={80} placeholder={t('Morning Movers, Beginners Together…')} className="rounded-[10px] border border-stone bg-bg px-3 py-2 text-base" /></label>
          <label className="grid gap-1 text-sm"><span className="font-semibold">{t('Who is it for?')}</span>
            <textarea name="description" maxLength={500} rows={3} placeholder={t('e.g. Early birds who do the 7am live class and want a bit of accountability.')} className="rounded-[10px] border border-stone bg-bg px-3 py-2 text-base" /></label>
          <p className="text-xs text-muted">{t('You’ll host it. Up to 12 members, and you can host up to two Circles.')}</p>
          <FormButton className="rounded-full bg-ink px-5 py-2 text-sm font-bold text-bg">{t('Start Circle')}</FormButton>
        </form>
      </details>
      <img src="/images/community-friends.webp" alt={t('BAYSE members together')} className="aspect-[16/7] w-full rounded-card object-cover" />
    </CommunityShell>
  );
}
