import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasAccount } from '@/lib/auth/account';
import { checkDevice } from '@/lib/devices';
import { zoomEnv } from '@/lib/env';
import { parseSessionId, type JoinRefusal } from '@/lib/live/session';
import { meetingFromLink, meetingName, signMeetingToken } from '@/lib/live/zoom';

// Hands a signed-in, booked member what the Zoom Meeting SDK needs to join one live class, and nothing else.
// The rules live in the database (live_class_sdk_join): plan includes live classes, an active booking for this
// exact class and date, the class is running, and the room is open (15 minutes before until the end).
// The Zoom Client Secret stays on the server: it signs the token here and is never returned or logged.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Never stored by the browser, Netlify's CDN or anything in between.
const NO_STORE = {
  'Cache-Control': 'private, no-store, no-cache, max-age=0, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Netlify-CDN-Cache-Control': 'no-store',
  Pragma: 'no-cache',
  Expires: '0',
  Vary: 'Cookie',
  'X-Robots-Tag': 'noindex, nofollow',
};

const refuse = (status: number, reason: JoinRefusal) => NextResponse.json({ ok: false, reason }, { status, headers: NO_STORE });

// Database refusal codes (see the migration) → HTTP status and the reason the room page shows.
const REFUSALS: Record<string, [number, JoinRefusal]> = {
  BL001: [401, 'signed_out'],
  BL002: [403, 'not_entitled'],
  BL003: [403, 'not_booked'],
  BL004: [409, 'not_running'],
  BL005: [409, 'not_open'],
  BL006: [409, 'finished'],
  BL007: [503, 'no_meeting'],
};

/** Only our own pages may ask: the browser says where the request came from, and it must be this site. */
function sameOrigin(request: NextRequest): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true; // older browsers on a same-origin request; the session cookie is SameSite=Lax
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').toLowerCase();
  try { return new URL(origin).host.toLowerCase() === host; } catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return refuse(403, 'bad_request');

  // 1. Signed in, verified with Supabase Auth (not just read from the cookie), with a real account.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return refuse(401, 'signed_out');
  if (!hasAccount(user)) return refuse(403, 'no_account');

  // 2. Which class and date.
  let body: unknown = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId((body as { session?: unknown } | null)?.session);
  if (!session) return refuse(400, 'bad_request');

  // 3. The same gates as the member area: one membership, one device; a current health check.
  if ((await checkDevice()) === 'limit') return refuse(403, 'device_limit');
  const { data: healthy } = await supabase.rpc('has_health_declaration');
  if (!healthy) return refuse(403, 'health_check');

  // 4. Entitlement, booking and timetable, checked in the database as this member. It also returns the meeting.
  const { data, error } = await supabase.rpc('live_class_sdk_join', { p_class: session.classId, p_date: session.date });
  if (error) {
    const known = REFUSALS[error.code ?? ''];
    if (known) return refuse(known[0], known[1]);
    console.error('[live/join] join check failed', error.code ?? 'unknown');
    return refuse(503, 'unavailable');
  }
  const row = (Array.isArray(data) ? data[0] : data) as { zoom_meeting_id: string | null; join_url: string | null; display_name: string | null } | null;
  const meeting = row ? meetingFromLink(row) : null;
  if (!meeting) return refuse(503, 'no_meeting');

  // 5. Sign the token as a participant (role 0). This route never signs the host role: instructors start a class
  // from their own room, through /api/live/host.
  const zoom = zoomEnv();
  if (!zoom) {
    console.error('[live/join] ZOOM_SDK_CLIENT_ID or ZOOM_SDK_CLIENT_SECRET is not available to this function');
    return refuse(503, 'unavailable');
  }
  let signature: string;
  try {
    signature = signMeetingToken({ clientId: zoom.clientId, clientSecret: zoom.clientSecret, meetingNumber: meeting.meetingNumber });
  } catch {
    console.error('[live/join] could not sign the join token');
    return refuse(503, 'unavailable');
  }

  // Only what ZoomMtg.join needs. The Client ID is public by design (it is also inside the token).
  return NextResponse.json({
    ok: true,
    signature,
    sdkKey: zoom.clientId,
    meetingNumber: meeting.meetingNumber,
    passWord: meeting.passcode,
    userName: meetingName(row?.display_name),
  }, { status: 200, headers: NO_STORE });
}

// Anything but POST gets nothing, and is not cached either.
export function GET() {
  return NextResponse.json({ ok: false, reason: 'bad_request' }, { status: 405, headers: { ...NO_STORE, Allow: 'POST' } });
}
