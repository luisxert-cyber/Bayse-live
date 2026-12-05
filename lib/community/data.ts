import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { levelFor } from '@/lib/daily/game';
import { makeT, type Translate } from '@/lib/i18n/translate';

export type Status = 'ok' | 'sign_in' | 'restricted' | 'membership' | 'profile';

export async function communityStatus(): Promise<Status> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('community_status');
  return ((data as string) ?? 'sign_in') as Status;
}

/** Display names for people the caller can already see in context (blocked people are left out). */
export async function namesFor(ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.rpc('public_names', { p_ids: unique });
  return new Map(((data ?? []) as { id: string; display_name: string }[]).map((r) => [r.id, r.display_name]));
}

/** Which of these people are BAYSE staff, for the "BAYSE team" badge. */
export async function staffIds(ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Set<string>();
  const supabase = await createClient();
  const { data } = await supabase.rpc('staff_ids', { p_ids: unique });
  return new Set(((data ?? []) as unknown[]).map((r) => (typeof r === 'string' ? r : (r as { staff_ids: string }).staff_ids)));
}

/** Level names for people the caller can see (members who hide their level are left out). */
export async function levelsFor(ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.rpc('member_levels', { p_ids: unique });
  return new Map(((data ?? []) as { user_id: string; points: number }[]).map((r) => [r.user_id, levelFor(r.points).name]));
}

export type ChatMessage = { id: string; authorId: string; author: string; mine: boolean; staff: boolean; level: string | null; body: string; created_at: string };
/** The latest messages in a chat room, oldest first. Row-level security hides rooms the member has not joined. */
export async function loadChat(groupId: string, me: string): Promise<ChatMessage[]> {
  const supabase = await createClient();
  const { data } = await supabase.from('room_messages').select('id, author_id, body, created_at').eq('group_id', groupId).is('hidden_at', null)
    .order('created_at', { ascending: false }).limit(80);
  const rows = (data ?? []).slice().reverse();
  const people = rows.map((r) => r.author_id as string);
  const [names, staff, levels] = await Promise.all([namesFor(people), staffIds(people), levelsFor(people)]);
  return rows.filter((r) => r.author_id === me || names.has(r.author_id)).map((r) => ({
    id: r.id, authorId: r.author_id, author: r.author_id === me ? 'You' : names.get(r.author_id)!, mine: r.author_id === me,
    staff: staff.has(r.author_id), level: levels.get(r.author_id) ?? null, body: r.body, created_at: r.created_at,
  }));
}

export type Pin = { id: string; label: string; title: string; body: string };
export async function loadPins(groupId: string): Promise<Pin[]> {
  const supabase = await createClient();
  const { data } = await supabase.from('community_pins').select('id, label, title, body').eq('group_id', groupId).order('position');
  return (data ?? []) as Pin[];
}

/** Real numbers for the community header. */
export async function communityPulse() {
  const supabase = await createClient();
  const [{ data: circles }, { count: upcoming }] = await Promise.all([
    supabase.rpc('list_circles'),
    supabase.from('activities').select('id', { count: 'exact', head: true }).eq('status', 'open').gt('starts_at', new Date().toISOString()),
  ]);
  const joinable = ((circles ?? []) as { is_member: boolean; member_count: number; max_members: number }[]).filter((circle) => !circle.is_member && circle.member_count < circle.max_members);
  return { circles: joinable.length, upcoming: upcoming ?? 0 };
}

export type FeedPost = {
  id: string; author: string; authorId: string; mine: boolean; staff: boolean; level: string | null; body: string; created_at: string; hidden: boolean;
  claps: number; clapped: boolean;
  comments: { id: string; author: string; authorId: string; mine: boolean; staff: boolean; level: string | null; body: string; created_at: string }[];
};

export async function loadFeed(groupId: string, me: string): Promise<FeedPost[]> {
  const supabase = await createClient();
  const { data: posts } = await supabase.from('posts').select('id, author_id, body, created_at, hidden_at')
    .eq('group_id', groupId).order('created_at', { ascending: false }).limit(40);
  const ids = (posts ?? []).map((p) => p.id as string);
  if (!ids.length) return [];
  const [{ data: comments }, { data: reactions }] = await Promise.all([
    // Keep the most recent replies in busy feeds; render each post's replies oldest-first below.
    supabase.from('comments').select('id, post_id, author_id, body, created_at').in('post_id', ids).is('hidden_at', null).order('created_at', { ascending: false }).limit(400),
    supabase.from('reactions').select('post_id, user_id').in('post_id', ids),
  ]);
  const people = [...(posts ?? []).map((p) => p.author_id as string), ...(comments ?? []).map((c) => c.author_id as string)];
  const [names, staff, levels] = await Promise.all([namesFor(people), staffIds(people), levelsFor(people)]);
  const nm = (id: string) => (id === me ? 'You' : names.get(id) ?? 'BAYSE member');
  return (posts ?? []).map((p) => ({
    id: p.id, authorId: p.author_id, author: nm(p.author_id), mine: p.author_id === me, staff: staff.has(p.author_id), level: levels.get(p.author_id) ?? null, body: p.body, created_at: p.created_at, hidden: Boolean(p.hidden_at),
    claps: (reactions ?? []).filter((r) => r.post_id === p.id).length,
    clapped: (reactions ?? []).some((r) => r.post_id === p.id && r.user_id === me),
    comments: (comments ?? []).filter((c) => c.post_id === p.id).slice().reverse().map((c) => ({ id: c.id, authorId: c.author_id, author: nm(c.author_id), mine: c.author_id === me, staff: staff.has(c.author_id), level: levels.get(c.author_id) ?? null, body: c.body, created_at: c.created_at })),
  }));
}

export const when = (iso: string, t: Translate = makeT(null), tag = 'en-GB') => {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return t('just now');
  if (mins < 60) return t('{n} min ago', { n: mins });
  if (mins < 60 * 24) return t('{n} h ago', { n: Math.round(mins / 60) });
  return d.toLocaleDateString(tag, { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
};

export const eventTime = (iso: string, tag = 'en-GB') => new Date(iso).toLocaleString(tag, {
  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Europe/London',
});
