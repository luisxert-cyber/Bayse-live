import { type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseSessionId } from '@/lib/live/session';
import { zoomFailure } from '@/lib/live/room';
import { answer, sameOrigin } from '@/lib/live/api';

// The live class room tells us here when Zoom refuses a join or a start, so the reason is in the site log
// instead of only on someone's phone. It records Zoom's error code and short message, nothing secret, and
// only for a signed-in person on our own pages.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return answer(403, { ok: false });
  let body: Record<string, unknown> | null = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId(body?.session);
  if (!session) return answer(400, { ok: false });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer(401, { ok: false });
  const f = zoomFailure({ errorCode: body?.code, errorMessage: body?.message, method: body?.method });
  console.error('[live/room] video join failed', JSON.stringify({
    class: session.classId, date: session.date, host: body?.host === true, view: body?.view === 'page' ? 'page' : 'window',
    code: f.code, method: f.method, message: f.message, token: f.token,
  }));
  return answer(200, { ok: true });
}
