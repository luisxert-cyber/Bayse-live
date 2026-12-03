import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ReplayCards, type ReplayCard } from '@/components/member/ReplayCards';
import { hasOnDemand } from '@/lib/auth/access';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { REPLAY_CARD_FIELDS } from '@/lib/video';

export const metadata = { title: 'Live class replays' };
const PAGE_SIZE = 12;

export default async function Replays({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireUser('/train/replays');
  if (!(await hasOnDemand())) redirect('/you/membership');
  const { page: rawPage } = await searchParams;
  const requested = Number(rawPage);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const start = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const { data: replays, error } = await supabase.from('video_classes').select(REPLAY_CARD_FIELDS)
    .eq('status', 'published').not('replay_class_id', 'is', null)
    .order('replay_date', { ascending: false }).order('published_at', { ascending: false }).order('id')
    .range(start, start + PAGE_SIZE).overrideTypes<ReplayCard[], { merge: false }>();
  if (!error && !replays?.length && page > 1) redirect('/train/replays');
  return (
    <main className="page space-y-5">
      <Link href="/train" className="text-sm text-muted hover:text-ink">← Train</Link>
      <h1 className="text-[30px] leading-none">Live class replays</h1>
      {replays?.length
        ? <ReplayCards replays={replays.slice(0, PAGE_SIZE)} />
        : <p className="text-sm text-muted">{error ? 'Replays are unavailable right now. Try again shortly.' : 'Approved live class recordings will appear here.'}</p>}
      {(page > 1 || (replays?.length ?? 0) > PAGE_SIZE) && (
        <nav className="flex gap-4 text-sm" aria-label="Replay pages">
          {page > 1 && <Link href={`/train/replays?page=${page - 1}`} className="underline">Newer replays</Link>}
          {(replays?.length ?? 0) > PAGE_SIZE && <Link href={`/train/replays?page=${page + 1}`} className="underline">Older replays</Link>}
        </nav>
      )}
    </main>
  );
}
