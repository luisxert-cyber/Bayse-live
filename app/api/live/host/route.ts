import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { zoomEnv, zoomHostEnv } from '@/lib/env';
import { parseSessionId, type HostRefusal } from '@/lib/live/session';
import { answer, sameOrigin, NO_STORE } from '@/lib/live/api';
import { fetchZoomHostZak, HOST_ROLE, meetingFromLink, meetingName, signMeetingToken } from '@/lib/live/zoom';

// Hands the class's instructor (or an admin) what the Zoom Meeting SDK needs to START one live class from the
// instructor's room, and nothing else. This is the only place the host role is signed.
// The rules live in the database (live_class_sdk_host): the caller teaches this class or is an admin, the class is
// running that day, and it is between 30 minutes before the start and 15 minutes after the end.
// The Meeting SDK and OAuth app secrets stay on the server. Only the short-lived host token reaches the room.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const refuse = (status: number, reason: HostRefusal) => answer(status, { ok: false, reason });

const REFUSALS: Record<string, [number, HostRefusal]> = {
  BH001: [401, 'signed_out'],
  BH002: [403, 'not_yours'],
  BH004: [409, 'not_running'],
  BH005: [409, 'not_open'],
  BH006: [409, 'finished'],
  BH007: [503, 'no_meeting'],
};

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return refuse(403, 'bad_request');

  // 1. Signed in, verified with Supabase Auth (not just read from the cookie).
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return refuse(401, 'signed_out');

  // 2. Which class and date.
  let body: unknown = null;
  try { body = await request.json(); } catch { body = null; }
  const session = parseSessionId((body as { session?: unknown } | null)?.session);
  if (!session) return refuse(400, 'bad_request');

  // 3. Is this their class, and is it time? Checked in the database as this person. It also returns the meeting.
  const { data, error } = await supabase.rpc('live_class_sdk_host', { p_class: session.classId, p_date: session.date });
  if (error) {
    const known = REFUSALS[error.code ?? ''];
    if (known) return refuse(known[0], known[1]);
    console.error('[live/host] host check failed', error.code ?? 'unknown');
    return refuse(503, 'unavailable');
  }
  const row = (Array.isArray(data) ? data[0] : data) as { zoom_meeting_id: string | null; join_url: string | null; display_name: string | null } | null;
  const meeting = row ? meetingFromLink(row) : null;
  if (!meeting) return refuse(503, 'no_meeting');

  // 4. Provide a meeting-specific host signature and the Zoom host's short-lived access key.
  const zoom = zoomEnv();
  const hostZoom = zoomHostEnv();
  if (!zoom) {
    console.error('[live/host] ZOOM_SDK_CLIENT_ID or ZOOM_SDK_CLIENT_SECRET is not available to this function');
    return refuse(503, 'unavailable');
  }
  if (!hostZoom) {
    console.error('[live/host] Server-to-Server Zoom credentials are unavailable');
    return refuse(503, 'unavailable');
  }
  let signature: string;
  let zak: string | null;
  try {
    signature = signMeetingToken({ clientId: zoom.clientId, clientSecret: zoom.clientSecret, meetingNumber: meeting.meetingNumber, role: HOST_ROLE });
    zak = await fetchZoomHostZak(hostZoom);
  } catch {
    console.error('[live/host] could not prepare Zoom host credentials');
    return refuse(503, 'unavailable');
  }
  if (!zak) return refuse(503, 'unavailable');

  return answer(200, {
    ok: true,
    signature,
    zak,
    sdkKey: zoom.clientId,
    meetingNumber: meeting.meetingNumber,
    passWord: meeting.passcode,
    userName: meetingName(row?.display_name, 'BAYSE'),
  });
}

// Anything but POST gets nothing, and is not cached either.
export function GET() {
  return NextResponse.json({ ok: false, reason: 'bad_request' }, { status: 405, headers: { ...NO_STORE, Allow: 'POST' } });
}
