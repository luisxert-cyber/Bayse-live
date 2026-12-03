import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId, hostPath, HOST_LATE_MINUTES } from '@/lib/live/session';
import { ClassChat } from '@/components/live/ClassChat';
import { LiveRoom } from '@/components/live/LiveRoom';
import { Wordmark } from '@/components/ui/Wordmark';

export const metadata = { title: 'Instructor room', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

type HostInfo = { class_name: string; minutes: number; starts_ts: string; runs: boolean; has_meeting: boolean; join_url: string | null };

/**
 * The BAYSE side of a live class.
 * - The class's instructor (or an admin) gets the instructor's room: the same branded room members see, with a
 *   Start class button. Starting opens the meeting as its host, inside this page, with the class chat beside it.
 * - Virtual assistants, and anyone who opens it with ?chat=1, get the class chat on its own: read what members
 *   are saying, post as BAYSE and remove messages.
 * The database decides who is who (live_class_host_info, live_chat_role); this page only shows the door.
 * Nothing secret is rendered here: the host token is only handed out by /api/live/host on Start class.
 */
export default async function InstructorRoom({ params, searchParams }: { params: Promise<{ session: string }>; searchParams: Promise<{ chat?: string }> }) {
  const { session: raw } = await params;
  const { chat } = await searchParams;
  const user = await getUser();
  if (!user) redirect('/staff');
  const session = parseSessionId(raw);
  if (!session) notFound();
  const id = `${session.classId}_${session.date}`;

  const supabase = await createClient();
  const [{ data: role, error }, { data: cls }, { data: info }] = await Promise.all([
    supabase.rpc('live_chat_role', { p_class: session.classId, p_date: session.date }),
    supabase.from('live_classes').select('name, starts_at, record_for_replay').eq('id', session.classId).maybeSingle(),
    // Comes back empty for anyone who may not start this class (and until the database has the function).
    supabase.rpc('live_class_host_info', { p_class: session.classId, p_date: session.date }),
  ]);
  const host = ((Array.isArray(info) ? info[0] : info) ?? null) as HostInfo | null;
  if (!host && !error && role !== 'bayse') redirect('/staff?denied=1');
  if (!cls) notFound();

  // The instructor's room: while the class is on the timetable for that day and has not long finished.
  if (host && chat !== '1' && host.runs) {
    const startsAt = Date.parse(host.starts_ts);
    if (Date.now() < startsAt + (host.minutes + HOST_LATE_MINUTES) * 60_000) {
      return (
        <LiveRoom
          host={{ backHref: '/teach/classes', zoomUrl: host.join_url, chatOnlyHref: `${hostPath(session.classId, session.date)}?chat=1` }}
          recordForReplay={cls.record_for_replay === true}
          instructor={null}
          session={id}
          classId={session.classId}
          classDate={session.date}
          name={host.class_name}
          minutes={host.minutes}
          startsAt={startsAt}
          serverNow={Date.now()}
        />
      );
    }
  }

  const day = new Date(`${session.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <main className="live-room flex h-dvh flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }} data-live-host>
      <div className="flex h-[56px] shrink-0 items-center gap-4 border-b border-stone px-4 sm:px-6">
        <Wordmark className="h-4 sm:h-5" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{(cls as { name: string }).name}</p>
        <p className="shrink-0 text-xs text-muted">{day} · {(cls as { starts_at: string }).starts_at.slice(0, 5)}</p>
      </div>
      {error ? (
        <p className="p-6 text-sm text-muted">The class chat is not switched on yet.</p>
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col">
          <p className="shrink-0 px-4 pt-4 text-sm text-muted">
            You are posting as BAYSE. Members see your messages highlighted. You can post from 15 minutes before the class until 15 minutes after it ends.
            {/* A plain link: a full page load into the room. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            {host && host.runs && chat === '1' && <> <a href={hostPath(session.classId, session.date)} className="underline">Open the instructor room</a></>}
          </p>
          <ClassChat session={id} canModerate className="mt-3 flex-1 border-t border-stone" />
        </div>
      )}
    </main>
  );
}
