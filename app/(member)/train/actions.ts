'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { workoutMinutes } from '@/lib/workouts/catalog';
import { findAnyWorkout } from '@/lib/workouts/builder';
import { programmeOfWorkout } from '@/lib/workouts/stages';

/** Record a finished guided workout for the signed-in member. */
export async function recordCompletion(key: string) {
  const w = findAnyWorkout(key);
  if (!w) return false;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { error } = await supabase.from('workout_completions').insert({ user_id: user.id, workout_key: w.key.slice(0, 40), minutes: workoutMinutes(w) });
  if (error) {
    console.error('[workout] could not record completion:', error.message);
    return false;
  }
  const programme = programmeOfWorkout(w.key);
  if (programme) revalidatePath(`/train/programmes/${programme.key}`);
  return true;
}

/** Record a finished workout the member built themselves. */
export async function recordCustom(minutes: number) {
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 120) return false;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { error } = await supabase.from('workout_completions').insert({ user_id: user.id, workout_key: 'custom', minutes: m });
  if (error) {
    console.error('[workout] could not record custom completion:', error.message);
    return false;
  }
  return true;
}

/** Record a finished filmed class (counts towards the week like any other class). */
export async function recordVideoCompletion(f: FormData) {
  const slug = String(f.get('slug') ?? '').slice(0, 60);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: v } = await supabase.from('video_classes').select('slug, minutes').eq('slug', slug).maybeSingle();
  if (!v) return;
  const { error } = await supabase.from('workout_completions').insert({ user_id: user.id, workout_key: `video:${v.slug}`.slice(0, 40), minutes: v.minutes });
  if (error) console.error('[video] could not record completion:', error.message);
  redirect('/today?done=1');
}
