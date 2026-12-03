import { type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId, type ChatMessage } from '@/lib/live/session';
import { answer, sameOrigin, CHAT_REFUSALS } from '@/lib/live/api';
import { parseRoomState } from '@/lib/live/extras';

// The BAYSE class chat. Who may read, post and remove is decided in the database (live_chat_list, live_chat_post,
// live_chat_delete): members booked on the class while the room is open, the class's instructor, and staff.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function refusal(code: string | undefined) {
  const known = CHAT_REFUSALS[code ?? ''];
  return known ? answer(known[0], { ok: false, reason: known[1] }) : answer(503, { ok: false, reason: 'unavailable' });
}

export async function GET(request: NextRequest) {
  const session = parseSessionId(request.nextUrl.searchParams.get('session'));
  if (!session) return answer(400, { ok: false, reason: 'invalid' });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false, reason: 'signed_out' });
  // "since" is the time the room was last told about reactions, so each check only brings the new ones.
  const asked = Date.parse(request.nextUrl.searchParams.get('since') ?? '');
  const since = Number.isNaN(asked) ? null : new Date(asked).toISOString();
  const [{ data, error }, extras] = await Promise.all([
    supabase.rpc('live_chat_list', { p_class: session.classId, p_date: session.date }),
    // The room's extras (pinned line, reactions, shout-outs, how many are in). The chat works without them.
    supabase.rpc('live_room_state', { p_class: session.classId, p_date: session.date, p_since: since }),
  ]);
  if (error) return refusal(error.code);
  // The database hands back the newest 200, newest first; the app shows oldest first.
  const messages = ((data ?? []) as ChatMessage[]).slice().reverse();
  return answer(200, { ok: true, messages, room: extras.error ? null : parseRoomState(extras.data) });
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return answer(403, { ok: false, reason: 'invalid' });
  let body: { session?: unknown; body?: unknown } | null = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId(body?.session);
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  if (!session || !text || text.length > 300) return answer(400, { ok: false, reason: 'invalid' });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false, reason: 'signed_out' });
  const { error } = await supabase.rpc('live_chat_post', { p_class: session.classId, p_date: session.date, p_body: text });
  if (error) return refusal(error.code);
  return answer(200, { ok: true });
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return answer(403, { ok: false, reason: 'invalid' });
  let body: { id?: unknown } | null = null;
  try { body = await request.json(); } catch { body = null; }
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
  if (!id) return answer(400, { ok: false, reason: 'invalid' });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false, reason: 'signed_out' });
  const { error } = await supabase.rpc('live_chat_delete', { p_id: id });
  if (error) return refusal(error.code);
  return answer(200, { ok: true });
}
