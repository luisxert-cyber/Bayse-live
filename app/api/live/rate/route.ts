import { type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId } from '@/lib/live/session';
import { answer, sameOrigin, CHAT_REFUSALS } from '@/lib/live/api';

// A member's star rating for a class they were booked on. The rules are in the database (live_class_rate).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return answer(403, { ok: false, reason: 'invalid' });
  let body: { session?: unknown; stars?: unknown } | null = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId(body?.session);
  const stars = typeof body?.stars === 'number' && Number.isInteger(body.stars) ? body.stars : 0;
  if (!session || stars < 1 || stars > 5) return answer(400, { ok: false, reason: 'invalid' });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false, reason: 'signed_out' });
  const { error } = await supabase.rpc('live_class_rate', { p_class: session.classId, p_date: session.date, p_stars: stars });
  if (error) {
    const known = CHAT_REFUSALS[error.code ?? ''];
    return known ? answer(known[0], { ok: false, reason: known[1] }) : answer(503, { ok: false, reason: 'unavailable' });
  }
  return answer(200, { ok: true });
}
