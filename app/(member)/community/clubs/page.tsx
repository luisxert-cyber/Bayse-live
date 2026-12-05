import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus, eventTime } from '@/lib/community/data';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { buttonClass } from '@/components/ui';
import { CLUB, FORMAT, LEVEL, PACE, TEMPLATES } from '@/lib/community/clubs';
import { HTML_LANG } from '@/lib/i18n/config';
import { getI18n } from '@/lib/i18n/server';
import { clubKind, communityHref } from '@/lib/community/navigation';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Clubs') };
}
export const dynamic = 'force-dynamic';


export default async function Clubs({ searchParams }: { searchParams: Promise<{ kind?: string; e?: string }> }) {
  const { t, locale } = await getI18n();
  const tag = HTML_LANG[locale];
  const user = await requireUser('/community/clubs');
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  const kind = clubKind(sp.kind);
  const supabase = await createClient();
  let q = supabase.from('activities').select('id, kind, title, venue_name, venue_area, starts_at, capacity, level, distance_km, pace, padel_format, host_id')
    .eq('status', 'open').gt('starts_at', new Date().toISOString()).order('starts_at').limit(60);
  if (kind) q = q.eq('kind', kind);
  const { data: acts, error } = await q;
  const ids = (acts ?? []).map((a) => a.id as string);
  const [{ data: counts }, { data: mine }] = await Promise.all([
    ids.length ? supabase.rpc('activity_counts', { p_ids: ids }) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from('activity_rsvps').select('activity_id, status').eq('user_id', user.id).in('activity_id', ids) : Promise.resolve({ data: [] }),
  ]);
  const count = new Map(((counts ?? []) as { activity_id: string; going: number; waiting: number }[]).map((c) => [c.activity_id, c]));
  const myStatus = new Map(((mine ?? []) as { activity_id: string; status: string }[]).map((r) => [r.activity_id, r.status]));
  const activities = acts ?? [];
  const isMine = (a: (typeof activities)[number]) => {
    const status = myStatus.get(a.id);
    return a.host_id === user.id || status === 'going' || status === 'waitlist';
  };
  const mineActivities = activities.filter(isMine);
  const upcoming = activities.filter((a) => !isMine(a));
  const card = (a: (typeof activities)[number]) => {
    const c = count.get(a.id), me = myStatus.get(a.id);
    const detail = communityHref(`/community/clubs/${a.id}`, { kind });
    const details = [a.kind === 'walk' && a.distance_km ? `${a.distance_km} km` : null, a.kind === 'walk' && a.pace ? t(PACE[a.pace] ?? a.pace) : null, a.level ? t(LEVEL[a.level] ?? a.level) : null, a.kind === 'padel' && a.padel_format ? t(FORMAT[a.padel_format] ?? a.padel_format) : null].filter(Boolean);
    return (
      <li key={a.id} className="rounded-card border border-stone bg-surface hover:border-ink">
        <Link href={detail} className="block p-4">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{CLUB[a.kind].icon} {t(CLUB[a.kind].label)}</p>
          <p className="mt-1 text-lg font-semibold">{a.title}</p>
          <p className="text-sm">{eventTime(a.starts_at, tag)} · {a.venue_name}{a.venue_area ? `, ${a.venue_area}` : ''}</p>
          {details.length > 0 && <p className="text-sm text-muted">{details.join(' · ')}</p>}
          <p className="mt-2 text-sm">
            {c && <span className="font-semibold">{t('{n} going', { n: `${c.going}${a.capacity ? `/${a.capacity}` : ''}` })}</span>}
            {c?.waiting ? <span className="text-muted"> · {t('{n} waiting', { n: c.waiting })}</span> : null}
            {a.host_id === user.id ? <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-bg">{t('You’re hosting')}</span>
              : me === 'going' ? <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-xs font-bold text-bg">{t('Going')}</span>
              : me === 'waitlist' ? <span className="ml-2 rounded-full border border-ink px-2 py-0.5 text-xs font-bold">{t('On the waiting list')}</span> : null}
          </p>
        </Link>
        {isMine(a) && (
          <Link href={communityHref(detail, {}, 'group-chat')} className="flex min-h-11 items-center border-t border-stone px-4 text-sm font-semibold underline underline-offset-4">{t('Group chat')}</Link>
        )}
      </li>
    );
  };
  const ideas = (
    <section className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Start something in one tap')}</h2>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {TEMPLATES.filter((x) => !kind || x.kind === kind).map((tpl) => (
          <Link key={tpl.key} href={communityHref('/community/clubs/new', { kind, t: tpl.key })} className="w-56 shrink-0 snap-start rounded-card border border-stone bg-surface p-4 hover:border-ink">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{CLUB[tpl.kind].icon} {t(CLUB[tpl.kind].label)}</p>
            <p className="mt-1 font-semibold">{t(tpl.title)}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted">{t(tpl.description)}</p>
            <p className="mt-2 text-sm font-semibold">{t('Host this →')}</p>
          </Link>
        ))}
      </div>
    </section>
  );
  return (
    <CommunityShell active="/community/clubs" title={t('Clubs')} intro={t('Padel games, walks and socials, arranged by members for members. Always meet in public places.')} e={sp.e ?? (error ? t('Something went wrong. Please try again.') : undefined)}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/community/clubs" aria-current={!kind ? 'true' : undefined} className="inline-flex min-h-11 items-center rounded-full border border-stone bg-surface px-3.5 text-sm aria-[current=true]:border-ink aria-[current=true]:font-bold">{t('All')}</Link>
        {Object.entries(CLUB).map(([k, c]) => (
          <Link key={k} href={`/community/clubs?kind=${k}`} aria-current={kind === k ? 'true' : undefined} className="inline-flex min-h-11 items-center rounded-full border border-stone bg-surface px-3.5 text-sm aria-[current=true]:border-ink aria-[current=true]:font-bold">{c.icon} {t(c.label)}</Link>
        ))}
        <Link href={communityHref('/community/clubs/new', { kind })} className={`${buttonClass('primary')} !px-4 ml-auto text-sm`}>{t('+ Start one')}</Link>
      </div>
      {mineActivities.length > 0 && (
        <section aria-labelledby="your-activities" className="space-y-2">
          <h2 id="your-activities" className="text-sm font-bold uppercase tracking-[0.1em]">{t('Your upcoming activities')}</h2>
          <ul className="grid gap-3 lg:grid-cols-2">{mineActivities.map(card)}</ul>
        </section>
      )}
      {!error && (upcoming.length > 0 || !mineActivities.length) && (
        <section aria-labelledby="upcoming-activities" className="space-y-2">
          <h2 id="upcoming-activities" className="text-sm font-bold uppercase tracking-[0.1em]">{t('Coming up')}</h2>
          {upcoming.length ? <ul className="grid gap-3 lg:grid-cols-2">{upcoming.map(card)}</ul> : (
            <div className="rounded-card border border-dashed border-stone px-4 py-5 text-center text-muted">
              <p>{kind ? t('Nothing planned yet in {club}.', { club: t(CLUB[kind].label) }) : t('Nothing planned in Clubs yet.')}</p>
              {kind && <Link href="/community/clubs" className="inline-flex min-h-11 items-center text-sm font-semibold underline">{t('Clear filters')}</Link>}
            </div>
          )}
        </section>
      )}
      {ideas}
      <img src="/images/community-studio-sign.webp" alt={t('BAYSE members together')} className="aspect-[16/7] w-full rounded-card object-cover" style={{ objectPosition: '50% 35%' }} />
    </CommunityShell>
  );
}
