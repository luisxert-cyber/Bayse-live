import { type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId } from '@/lib/live/session';
import { answer, sameOrigin, CHAT_REFUSALS } from '@/lib/live/api';
import { isReaction, PIN_MAX, SHOUT_MAX } from '@/lib/live/extras';

// The live class room's extras: a reaction from anyone in the class, and a shout-out or a pinned line from BAYSE.
// Who may do what is decided in the database (live_react, live_shout, live_pin_set).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return answer(403, { ok: false, reason: 'invalid' });
  let body: { session?: unknown; action?: unknown; kind?: unknown; body?: unknown; about?: unknown } | null = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId(body?.session);
  const action = body?.action;
  if (!session || (action !== 'react' && action !== 'shout' && action !== 'pin')) return answer(400, { ok: false, reason: 'invalid' });
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  if (action === 'react' && !isReaction(body?.kind)) return answer(400, { ok: false, reason: 'invalid' });
  if (action === 'shout' && (!text || text.length > SHOUT_MAX)) return answer(400, { ok: false, reason: 'invalid' });
  if (action === 'pin' && text.length > PIN_MAX) return answer(400, { ok: false, reason: 'invalid' });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false, reason: 'signed_out' });

  const where = { p_class: session.classId, p_date: session.date };
  const { error } = action === 'react'
    ? await supabase.rpc('live_react', { ...where, p_kind: body?.kind })
    : action === 'shout'
      ? await supabase.rpc('live_shout', { ...where, p_body: text, p_about: typeof body?.about === 'string' && UUID.test(body.about) ? body.about : null })
      : await supabase.rpc('live_pin_set', { ...where, p_body: text });
  if (error) {
    const known = CHAT_REFUSALS[error.code ?? ''];
    return known ? answer(known[0], { ok: false, reason: known[1] }) : answer(503, { ok: false, reason: 'unavailable' });
  }
  return answer(200, { ok: true });
}
