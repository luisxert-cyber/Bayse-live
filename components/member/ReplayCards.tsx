import Link from 'next/link';
import { ukDate } from '@/lib/teach/format';
import { VIDEO_STYLES, coverUrl } from '@/lib/video';

export type ReplayCard = {
  slug: string;
  title: string;
  minutes: number;
  style: string;
  level: string;
  cover_path: string | null;
  replay_date: string;
  instructors: { display_name: string } | null;
};

export function ReplayCards({ replays }: { replays: ReplayCard[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {replays.map((v) => (
        <Link key={v.slug} href={`/train/video/${v.slug}`} className="group flex items-center gap-4 rounded-card border border-stone bg-surface p-3 hover:border-ink" data-replay-card>
          <div className="flex aspect-video w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-bg">
            {v.cover_path
              ? <img src={coverUrl(v.cover_path)!} alt="" className="h-full w-full object-cover" />
              : <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden><path d="M8 5v14l11-7z" /></svg>}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{ukDate(`${v.replay_date}T12:00:00Z`)}</p>
            <p className="font-display text-lg font-extrabold uppercase leading-tight">{v.title}</p>
            <p className="mt-1 text-xs text-muted">{v.minutes} min · {v.level} · {VIDEO_STYLES[v.style]}{v.instructors?.display_name ? ` · ${v.instructors.display_name}` : ''}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
