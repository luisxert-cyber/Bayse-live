import Link from 'next/link';
import { requireStaff } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { Notice } from '@/components/ui';
import { VideoClassForm } from '@/components/admin/VideoClassForm';
import { REPLAY_BUCKET, REPLAY_LINK_SECONDS, VIDEO_STYLES, coverUrl } from '@/lib/video';
import { WEEKDAYS, ukDate } from '@/lib/teach/format';
import { ukToday } from '@/lib/daily/day';
import { setVideoStatus, deleteVideoClass } from './actions';

export const metadata = { title: 'On-demand classes' };
export const dynamic = 'force-dynamic';

const btn = 'inline-flex min-h-[36px] items-center border border-white px-3 text-xs font-bold uppercase hover:bg-white hover:text-black';

export default async function OnDemand({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { canPublish, isAdmin } = await requireStaff('content');
  const sp = await searchParams;
  const supabase = await createClient();
  const newReplay = isAdmin && sp.replay === 'new' && !sp.edit;
  const library = supabase.from('video_classes').select('*, instructors(display_name)').order('status').order('sort').order('created_at', { ascending: false });
  if (!isAdmin) library.is('replay_class_id', null);
  const [{ data: classes }, { data: instructors }, { data: liveClasses }] = await Promise.all([
    library,
    supabase.from('instructors').select('id, display_name').eq('active', true).order('display_name'),
    newReplay
      ? supabase.from('live_classes').select('id, name, starts_at, weekday, one_off_date, minutes').eq('status', 'live').order('weekday').order('starts_at')
      : { data: null },
  ]);
  const edit = sp.edit ? classes?.find((c) => c.id === sp.edit) : null;
  const preview = isAdmin && edit?.replay_class_id && edit.video_path
    ? (await supabase.storage.from(REPLAY_BUCKET).createSignedUrl(edit.video_path, REPLAY_LINK_SECONDS)).data?.signedUrl
    : null;
  const replayClasses = (liveClasses ?? []).map((c) => ({
    id: c.id, name: c.name, minutes: c.minutes,
    label: `${c.name} · ${c.one_off_date ? ukDate(`${c.one_off_date}T12:00:00Z`) : WEEKDAYS[c.weekday - 1]} ${c.starts_at.slice(0, 5)}`,
  }));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">On-demand classes</h1>
        <p className="mt-1 max-w-[70ch] text-sm text-muted">Upload filmed classes for the member library. Members with on-demand access can watch published classes. Filmed classes marked free are open to everyone signed in.</p>
        {isAdmin && !newReplay && <Link href="/admin/on-demand?replay=new" className={`${btn} mt-3`}>Add Zoom replay</Link>}
      </div>
      {sp.ok && <Notice tone="success">{sp.ok === 'deleted' ? 'Class deleted.' : sp.ok === 'replay' ? 'Replay saved. Open it in the library to review or publish.' : 'Saved.'}</Notice>}
      {sp.error && <Notice tone="error">{sp.error === 'review' ? 'Review the current video and confirm it is ready to publish.' : 'That change could not be made.'}</Notice>}

      <section className="space-y-2">
        <h2 className="font-bold">{edit ? `Edit ${edit.title}` : newReplay ? 'Add Zoom replay' : 'Upload a new class'}</h2>
        {(edit || newReplay) && <Link href="/admin/on-demand" className="text-xs underline">Back to library</Link>}
        {newReplay && <p className="max-w-[70ch] text-sm text-muted">Download the class MP4 from <a href="https://zoom.us/recording" target="_blank" rel="noopener noreferrer" className="underline">Zoom Recordings</a>. Trim out any member video, voices or personal details before uploading.</p>}
        {edit?.replay_date && <p className="text-sm text-muted">Recorded {ukDate(`${edit.replay_date}T12:00:00Z`)}</p>}
        {edit?.replay_class_id && (
          <div className="space-y-3 border border-stone p-4">
            <h3 className="font-bold">Review the replay</h3>
            {preview ? (
              <>
                <video src={preview} controls playsInline preload="metadata" className="max-h-[55vh] w-full bg-black" aria-label="Private replay preview" />
                {edit.status !== 'published' && (
                  <form action={setVideoStatus} className="space-y-3 text-sm">
                    <input type="hidden" name="id" value={edit.id} />
                    <input type="hidden" name="status" value="published" />
                    <input type="hidden" name="video_path" value={edit.video_path} />
                    <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="reviewed" required />I reviewed the full replay. Only the instructor appears or can be heard, and member details are absent.</label>
                    <button className={btn}>Publish to on demand</button>
                  </form>
                )}
              </>
            ) : <Notice tone="warning">The preview could not be loaded. Upload the MP4 again before publishing.</Notice>}
          </div>
        )}
        <VideoClassForm
          key={edit?.id ?? (newReplay ? 'replay' : 'new')}
          v={edit ?? undefined}
          instructors={instructors ?? []}
          isAdmin={canPublish}
          replayClasses={newReplay ? replayClasses : undefined}
          today={newReplay ? ukToday() : undefined}
        />
      </section>

      <section>
        <p className="mb-2 font-bold">Library ({classes?.length ?? 0})</p>
        <ul className="divide-y divide-stone border border-stone">
          {(classes ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-4 p-3 text-sm">
              <div className="h-16 w-28 shrink-0 overflow-hidden border border-stone bg-surface">{c.cover_path && <img src={coverUrl(c.cover_path)!} alt="" className="h-full w-full object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{c.title}</p>
                <p className="text-xs text-muted">{VIDEO_STYLES[c.style]} · {c.level} · {c.minutes} min · {(c.instructors as { display_name: string } | null)?.display_name ?? 'BAYSE team'}{c.free ? ' · free' : ''}</p>
                <p className="text-xs text-muted">{c.status === 'published' ? `Published ${c.published_at ? ukDate(c.published_at) : ''}` : c.status === 'hidden' ? 'Hidden' : 'Draft'} · {c.replay_date ? `Zoom replay · ${ukDate(`${c.replay_date}T12:00:00Z`)}` : c.video_path ? 'uploaded video' : c.video_url ? 'linked video' : 'no video yet'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {c.status === 'published' && <Link href={`/train/video/${c.slug}`} className={btn}>Watch</Link>}
                <Link href={`/admin/on-demand?edit=${c.id}`} className={btn}>{c.replay_class_id && c.status !== 'published' ? 'Review replay' : 'Edit'}</Link>
                {canPublish && (!c.replay_class_id || c.status === 'published') && <form action={setVideoStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={c.status === 'published' ? 'hidden' : 'published'} /><button className={btn}>{c.status === 'published' ? 'Hide' : 'Publish'}</button></form>}
                {canPublish && <form action={deleteVideoClass}><input type="hidden" name="id" value={c.id} /><button className={btn}>Delete</button></form>}
              </div>
            </li>
          ))}
          {!classes?.length && <li className="p-6 text-center text-sm text-muted">No filmed classes yet. Upload the first one above.</li>}
        </ul>
      </section>
    </div>
  );
}
