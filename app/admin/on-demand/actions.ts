'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireStaff } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId } from '@/lib/live/session';
import { ukToday } from '@/lib/daily/day';
import { REPLAY_BUCKET } from '@/lib/video';

const s = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'class';

export async function saveVideoClass(f: FormData): Promise<{ error?: string; ok?: boolean }> {
  const { canPublish, isAdmin } = await requireStaff('content');
  const supabase = await createClient();
  const id = z.string().uuid().safeParse(f.get('id'));
  const previous = id.success
    ? (await supabase.from('video_classes').select('video_path, replay_class_id').eq('id', id.data).maybeSingle()).data
    : null;
  if (f.get('id') && !previous) return { error: 'This class could not be found.' };
  const newReplay = !id.success && f.get('source') === 'zoom';
  const replay = newReplay || !!previous?.replay_class_id;
  if (replay && !isAdmin) return { error: 'Only a BAYSE admin can upload a Zoom replay.' };
  const videoPath = s(f, 'video_path', 200);
  const videoUrl = s(f, 'video_url', 500);
  if (videoPath && !/^[0-9a-f-]+\.(mp4|mov|webm)$/.test(videoPath)) return { error: 'Invalid video file.' };
  if (videoUrl && !/^https:\/\//.test(videoUrl)) return { error: 'The video link must start with https://' };
  if (replay && (videoUrl || !/^[0-9a-f-]+\.mp4$/.test(videoPath))) return { error: 'Upload a Zoom MP4 for this replay.' };
  const changedReplay = replay && previous?.video_path !== videoPath;
  if (changedReplay) {
    const { error } = await supabase.storage.from(REPLAY_BUCKET).info(videoPath);
    if (error) return { error: 'The replay upload could not be found. Upload the MP4 again.' };
  }

  const session = newReplay ? parseSessionId(`${s(f, 'replay_class_id', 36)}_${s(f, 'replay_date', 10)}`) : null;
  if (newReplay && (!session || session.date > ukToday())) return { error: 'Choose a live class and the date it was recorded.' };
  if (session) {
    const [{ data: cls }, { data: cancelled, error: cancellationError }] = await Promise.all([
      supabase.from('live_classes').select('one_off_date, weekday').eq('id', session.classId).maybeSingle(),
      supabase.from('live_class_cancellations').select('class_id').eq('class_id', session.classId).eq('class_date', session.date).maybeSingle(),
    ]);
    const weekday = new Date(`${session.date}T12:00:00Z`).getUTCDay() || 7;
    if (!cls || cancelled || cancellationError || (cls.one_off_date ? session.date !== cls.one_off_date : weekday !== cls.weekday)) {
      return { error: 'That class was not scheduled on this date. Check the date in Zoom.' };
    }
  }
  const coverPath = s(f, 'cover_path', 200);
  const row = {
    title: s(f, 'title', 80),
    description: s(f, 'description', 800) || null,
    style: z.enum(['mat', 'sculpt', 'stretch', 'prenatal', 'beginner', 'reformer']).catch('mat').parse(f.get('style')),
    level: z.enum(['Gentle', 'Steady', 'Strong']).catch('Steady').parse(f.get('level')),
    minutes: Math.max(1, Math.min(180, Number(f.get('minutes')) || 30)),
    sort: Math.max(0, Math.min(999, Number(f.get('sort')) || 100)),
    equipment: f.getAll('equipment').map(String).slice(0, 8),
    instructor_id: z.string().uuid().safeParse(f.get('instructor_id')).success ? String(f.get('instructor_id')) : null,
    video_path: videoPath || null,
    video_url: videoUrl || null,
    cover_path: /^[0-9a-f-]+\.(jpg|png|webp)$/.test(coverPath) ? coverPath : null,
    free: !replay && f.get('free') === 'on',
    ...(replay
      ? changedReplay ? { status: 'draft' } : {}
      : canPublish ? { status: z.enum(['draft', 'published', 'hidden']).catch('draft').parse(f.get('status')) } : {}),
  };
  if (row.title.length < 2) return { error: 'Add a class name.' };
  if (row.status === 'published' && !row.video_path && !row.video_url) return { error: 'Add a video before publishing.' };
  if (id.success) {
    const update = supabase.from('video_classes').update(row, { count: 'exact' }).eq('id', id.data);
    if (replay) update.eq('video_path', previous!.video_path);
    const { error, count } = await update;
    if (error || !count) return { error: 'Could not save changes. Refresh the class and try again.' };
    if (changedReplay && previous?.video_path) {
      const { error: cleanup } = await supabase.storage.from(REPLAY_BUCKET).remove([previous.video_path]);
      if (cleanup) console.error('[replay] could not remove the previous upload', cleanup.name);
    }
  } else {
    let slug = slugify(row.title);
    if (session) {
      slug = `replay-${session.date}-${session.classId}`;
    } else {
      const { data: taken } = await supabase.from('video_classes').select('slug').like('slug', `${slug}%`);
      if (taken?.some((t) => t.slug === slug)) slug = `${slug}-${(taken?.length ?? 0) + 1}`;
    }
    const { error } = await supabase.from('video_classes').insert({
      ...row, slug,
      ...(session && { replay_class_id: session.classId, replay_date: session.date }),
    });
    if (session && error?.code === '23505') {
      const { data: existing } = await supabase.from('video_classes').select('video_path').eq('slug', slug).maybeSingle();
      return existing?.video_path === videoPath ? { ok: true } : { error: 'There is already a replay for this class date. Edit it in the library.' };
    }
    if (error) return { error: 'Could not save the class.' };
  }
  revalidatePath('/admin/on-demand');
  revalidatePath('/train');
  return { ok: true };
}

export async function setVideoStatus(f: FormData) {
  const { canPublish, isAdmin } = await requireStaff('content');
  if (!canPublish) redirect('/admin/on-demand?error=1');
  const supabase = await createClient();
  const id = z.string().uuid().parse(f.get('id'));
  const status = z.enum(['draft', 'published', 'hidden']).parse(f.get('status'));
  const { data: v } = await supabase.from('video_classes').select('replay_class_id, video_path').eq('id', id).maybeSingle();
  if (!v) redirect('/admin/on-demand?error=1');
  const update = supabase.from('video_classes').update({ status }, { count: 'exact' }).eq('id', id);
  if (v.replay_class_id) {
    if (!isAdmin) redirect('/admin/on-demand?error=1');
    if (status === 'published') {
      if (f.get('reviewed') !== 'on' || !v.video_path || f.get('video_path') !== v.video_path) {
        redirect(`/admin/on-demand?edit=${id}&error=review`);
      }
      const { error } = await supabase.storage.from(REPLAY_BUCKET).info(v.video_path);
      if (error) redirect(`/admin/on-demand?edit=${id}&error=1`);
      update.eq('video_path', v.video_path);
    }
  } else {
    update.is('replay_class_id', null);
  }
  const { error, count } = await update;
  revalidatePath('/admin/on-demand');
  revalidatePath('/train');
  redirect(`/admin/on-demand?${error || !count ? 'error=1' : 'ok=status'}`);
}

export async function deleteVideoClass(f: FormData) {
  await requireStaff('content');
  const supabase = await createClient();
  const id = z.string().uuid().parse(f.get('id'));
  const { data: v } = await supabase.from('video_classes').select('video_path, cover_path, replay_class_id').eq('id', id).maybeSingle();
  const { error, count } = await supabase.from('video_classes').delete({ count: 'exact' }).eq('id', id);
  if (!error && count) {
    if (v?.video_path) await supabase.storage.from(v.replay_class_id ? REPLAY_BUCKET : 'class-videos').remove([v.video_path]);
    if (v?.cover_path) await supabase.storage.from('class-covers').remove([v.cover_path]);
  }
  revalidatePath('/admin/on-demand');
  redirect(`/admin/on-demand?${error || !count ? 'error=1' : 'ok=deleted'}`);
}
