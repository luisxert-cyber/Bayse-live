import 'server-only';
import { createClient } from '@/lib/supabase/server';
import type { Completion } from './progress';

/** Everything BAYSE Daily and Progress need for one member, read with their own session (RLS applies). */
export async function loadDaily(userId: string) {
  const supabase = await createClient();
  const [{ data: rows, error: completionError }, { data: answers }, { data: rec }, { data: canLive }, { data: canClasses }] = await Promise.all([
    supabase.from('workout_completions').select('workout_key, minutes, completed_at').eq('user_id', userId).order('completed_at', { ascending: false }).limit(1000),
    supabase.from('onboarding_answers').select('goals, session_length, sessions_per_week, experience').eq('user_id', userId).maybeSingle(),
    supabase.from('programme_recommendations').select('sessions_per_week').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.rpc('has_entitlement', { k: 'live_classes' }),
    supabase.rpc('has_entitlement', { k: 'on_demand' }),
  ]);
  const completions: Completion[] = (rows ?? []).map((r) => ({ key: r.workout_key as string, minutes: r.minutes as number, at: r.completed_at as string }));
  return {
    completions,
    completionsAvailable: completionError === null,
    goals: (answers?.goals as string[] | null) ?? [],
    sessionLength: (answers?.session_length as string | null) ?? null,
    experience: (answers?.experience as string | null) ?? null,
    weeklyGoal: (rec?.sessions_per_week as number | null) ?? (answers?.sessions_per_week as number | null) ?? 3,
    canLive: canLive === true,
    canClasses: canClasses === true,
  };
}
