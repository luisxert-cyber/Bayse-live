'use server';

import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { parseClassKey } from '@/lib/workouts/class-finder';
import { findAnyWorkout } from '@/lib/workouts/builder';

export async function setClassSaved(key: string, saved: boolean) {
  const parsed = typeof key === 'string' ? parseClassKey(key) : null;
  if (!parsed || typeof saved !== 'boolean') return false;
  const user = await getUser();
  if (!user || user.is_anonymous) return false;
  const supabase = await createClient();

  if (saved) {
    if (parsed.kind === 'guided' && !findAnyWorkout(parsed.slug)) return false;
    if (parsed.kind === 'video') {
      const { data } = await supabase.from('video_classes').select('id').eq('slug', parsed.slug).eq('status', 'published').maybeSingle();
      if (!data) return false;
    }
  }

  const { error } = saved
    ? await supabase.from('member_saved_classes').upsert({ class_key: key }, { onConflict: 'user_id,class_key', ignoreDuplicates: true })
    : await supabase.from('member_saved_classes').delete().eq('user_id', user.id).eq('class_key', key);
  if (error) return false;
  revalidatePath('/train');
  return true;
}
