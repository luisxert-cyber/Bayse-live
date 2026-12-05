import { FormButton } from '@/components/ui/FormButton';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { communityStatus, eventTime, namesFor, when } from '@/lib/community/data';
import { CLUB, FORMAT, LEVEL, PACE } from '@/lib/community/clubs';
import { CommunityShell, Gate } from '@/components/community/Shell';
import { ReportBlock } from '@/components/community/ReportBlock';
import { joinActivity, leaveActivity, cancelActivity, sendMessage } from '../../actions';
import { getI18n } from '@/lib/i18n/server';
import { Notice } from '@/components/ui';
import { HTML_LANG } from '@/lib/i18n/config';
import { clubKind, communityHref } from '@/lib/community/navigation';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Activity') };
}
export const dynamic = 'force-dynamic';

export default async function Activity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string; kind?: string }> }) {
  const { t, locale } = await getI18n();
  const { id } = await params;
  const user = await requireUser(`/community/clubs/${id}`);
  const status = await communityStatus();
  if (status !== 'ok') return <Gate status={status} />;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: a } = await supabase.from('activities').select('*').eq('id', id).maybeSingle();
  if (!a) notFound();
  const kind = clubKind(sp.kind);
  const back = communityHref(`/community/clubs/${id}`, { kind });
  const returnLink = { href: communityHref('/community/clubs', { kind }), label: kind ? `← ${t(CLUB[kind].label)}` : t('← All activities') };
  const host = a.host_id === user.id;
  const [{ data: counts }, { data: rsvps, error: rsvpError }] = await Promise.all([
    supabase.rpc('activity_counts', { p_ids: [id] }),
    supabase.from('activity_rsvps').select('user_id, status').eq('activity_id', id).in('status', ['going', 'waitlist']).order('updated_at'),
  ]);
  const c = ((counts ?? []) as { going: number; waiting: number }[])[0];
  const mine = (rsvps ?? []).find((r) => r.user_id === user.id)?.status as string | undefined;
  const participant = host || Boolean(mine);
  const { data: recent, error: chatError } = participant
    ? await supabase.from('activity_messages').select('id, author_id, body, created_at').eq('activity_id', id).order('created_at', { ascending: false }).limit(200)
    : { data: [], error: null };
  const msgs = (recent ?? []).slice().reverse();
  const names = await namesFor([a.host_id, ...(rsvps ?? []).map((r) => r.user_id as string), ...(msgs ?? []).map((m) => m.author_id as string)]);
  const nm = (u: string) => (u === user.id ? t('You') : names.get(u) ?? t('BAYSE member'));
  const going = (rsvps ?? []).filter((r) => r.status === 'going'), waiting = (rsvps ?? []).filter((r) => r.status === 'waitlist');
  const full = c && a.capacity != null && c.going >= a.capacity;
  const open = a.status === 'open' && new Date(a.starts_at) > new Date();
  const facts = [
    eventTime(a.starts_at, HTML_LANG[locale]),
    `${a.venue_name}${a.venue_area ? `, ${a.venue_area}` : ''}`,
    a.level ? t(LEVEL[a.level] ?? a.level) : null,
    a.kind === 'padel' && a.padel_format ? t('Format: {format}', { format: t(FORMAT[a.padel_format] ?? a.padel_format) }) : null,
    a.kind === 'walk' && a.distance_km ? `${a.distance_km} km${a.pace ? `, ${t(PACE[a.pace] ?? a.pace)}` : ''}` : null,
    a.repeats_weekly ? t('Every week') : null,
  ].filter(Boolean) as string[];

  return (
    <CommunityShell active="/community/clubs" title={a.title} returnLink={returnLink} e={sp.e} ok={sp.ok}>
      <div className="rounded-card border border-stone bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted">{CLUB[a.kind]?.icon} {CLUB[a.kind] ? t(CLUB[a.kind].label) : ''} · {t('hosted by {name}', { name: nm(a.host_id) })}</p>
          {!host && <ReportBlock targetType="activity" targetId={a.id} userId={a.host_id} name={nm(a.host_id)} back={back} />}
        </div>
        {a.status === 'cancelled' && <p className="mt-2 rounded-xl bg-bg px-3 py-2 text-sm font-semibold">{t('This activity has been cancelled.')}</p>}
        <ul className="mt-2 space-y-1 text-sm">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
        {a.description && <p className="mt-3 whitespace-pre-wrap text-sm">{a.description}</p>}
        {c && <p className="mt-3 font-semibold">{t('{n} going', { n: `${c.going}${a.capacity ? `/${a.capacity}` : ''}` })}{c.waiting ? ` · ${t('{n} waiting', { n: c.waiting })}` : ''}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {participant && <Link href="#group-chat" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-bold text-bg">{t('Group chat')}</Link>}
          {open && !host && !mine && !rsvpError && (
            <form action={joinActivity}><input type="hidden" name="activity_id" value={a.id} /><input type="hidden" name="back" value={back} />
              <FormButton className="rounded-full bg-ink px-5 py-2 text-sm font-bold text-bg">{full ? t('Join the waiting list') : t('Join')}</FormButton></form>
          )}
          {open && !host && mine && (
            <form action={leaveActivity}><input type="hidden" name="activity_id" value={a.id} /><input type="hidden" name="back" value={back} />
              <FormButton className="rounded-full border border-stone px-5 py-2 text-sm">{mine === 'waitlist' ? t('Leave the waiting list') : t('I can’t make it')}</FormButton></form>
          )}
          {open && host && (
            <form action={cancelActivity}><input type="hidden" name="activity_id" value={a.id} /><input type="hidden" name="back" value={back} />
              <FormButton className="rounded-full border border-stone px-5 py-2 text-sm">{t('Cancel this activity')}</FormButton></form>
          )}
        </div>
        {mine === 'waitlist' && <p className="mt-2 text-sm text-muted">{t('You’re on the waiting list. If a place frees up it’s yours automatically.')}</p>}
      </div>

      {sp.ok === 'joined' && mine === 'going' && <Notice tone="success">{t('Going')}</Notice>}
      {rsvpError && <Notice tone="warning">{t('Couldn’t load the guest list. Please try again.')}</Notice>}
      {participant ? (
        <>
          {!rsvpError && <section className="space-y-1 text-sm">
            <h2 className="text-sm font-bold uppercase tracking-[0.1em]">{t('Who’s going')}</h2>
            <p>{going.map((r) => nm(r.user_id)).join(', ') || '—'}</p>
            {waiting.length > 0 && <p className="text-muted">{t('Waiting: {names}', { names: waiting.map((r) => nm(r.user_id)).join(', ') })}</p>}
          </section>}
          <section id="group-chat" aria-labelledby="group-chat-title" className="scroll-mt-24 space-y-2">
            <h2 id="group-chat-title" className="text-sm font-bold uppercase tracking-[0.1em]">{t('Group chat')}</h2>
            {chatError ? <Notice tone="warning">{t('Couldn’t load the group chat. Please try again.')}</Notice> : <ul className="space-y-2">
              {(msgs ?? []).map((m) => (
                <li key={m.id} className="rounded-xl bg-surface px-3 py-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p><span className="font-semibold">{nm(m.author_id)}</span> <span className="text-muted">· {when(m.created_at, t, HTML_LANG[locale])}</span></p>
                    {m.author_id !== user.id && <ReportBlock targetType="activity_message" targetId={m.id} userId={m.author_id} name={nm(m.author_id)} back={back} />}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
                </li>
              ))}
              {!msgs.length && <li className="text-sm text-muted">{a.status === 'open' ? t('No messages yet. Say hello and sort out the details.') : t('No messages were posted.')}</li>}
            </ul>}
            {a.status === 'open' && !chatError && (
              <form action={sendMessage} className="flex gap-2">
                <input type="hidden" name="activity_id" value={a.id} /><input type="hidden" name="back" value={back} />
                <label htmlFor="msg" className="sr-only">{t('Message')}</label>
                <input id="msg" name="body" required maxLength={1000} placeholder={t('Message the group')} className="min-w-0 flex-1 rounded-[10px] border border-stone bg-bg px-3 py-2 text-base" />
                <FormButton className="min-h-11 rounded-full bg-ink px-4 text-sm font-bold text-bg">{t('Send')}</FormButton>
              </form>
            )}
          </section>
        </>
      ) : !rsvpError && open && <p className="text-sm text-muted">{t('Join to see who’s going and chat with the group.')}</p>}
    </CommunityShell>
  );
}
