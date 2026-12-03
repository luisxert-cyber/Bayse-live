import { notFound, redirect } from 'next/navigation';
import { getUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId } from '@/lib/live/session';
import { ClassChat } from '@/components/live/ClassChat';
import { Wordmark } from '@/components/ui/Wordmark';

export const metadata = { title: 'Class chat', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * The BAYSE side of a class's chat: read what members are saying, post as BAYSE and remove messages.
 * For the class's instructor and for staff (admins and virtual assistants). The database decides who that is
 * (live_chat_role); this page only shows the door.
 */
export default async function ClassChatHost({ params }: { params: Promise<{ session: string }> }) {
  const { session: raw } = await params;
  const user = await getUser();
  if (!user) redirect('/staff');
  const session = parseSessionId(raw);
  if (!session) notFound();

  const supabase = await createClient();
  const [{ data: role, error }, { data: cls }] = await Promise.all([
    supabase.rpc('live_chat_role', { p_class: session.classId, p_date: session.date }),
    supabase.from('live_classes').select('name, starts_at').eq('id', session.classId).maybeSingle(),
  ]);
  if (!error && role !== 'bayse') redirect('/staff?denied=1');
  if (!cls) notFound();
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
          <p className="shrink-0 px-4 pt-4 text-sm text-muted">You are posting as BAYSE. Members see your messages highlighted. You can post from 15 minutes before the class until 15 minutes after it ends.</p>
          <ClassChat session={`${session.classId}_${session.date}`} canModerate className="mt-3 flex-1 border-t border-stone" />
        </div>
      )}
    </main>
  );
}
