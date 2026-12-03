// Zoom Meeting SDK helpers for the server: read the meeting number and passcode from a saved Zoom link,
// sign the Meeting SDK JWT, and fetch a short-lived Zoom Access Key for an approved host.
// The app secrets and Zoom OAuth access token stay on the server.
// https://developers.zoom.us/docs/meeting-sdk/auth/
import { createHmac } from 'node:crypto';

export type ZoomMeeting = { meetingNumber: string; passcode: string };

/**
 * The meeting number and passcode for a class, from what the back office saved (live_class_links).
 * Only real Zoom links are accepted. The passcode is the `pwd` value in the link ('' when the meeting has none).
 */
export function meetingFromLink(link: { zoom_meeting_id?: string | null; join_url?: string | null }): ZoomMeeting | null {
  let url: URL | null = null;
  try { url = link.join_url ? new URL(link.join_url) : null; } catch { url = null; }
  if (url && (url.protocol !== 'https:' || !/(^|\.)zoom\.us$/.test(url.hostname))) url = null;
  const saved = (link.zoom_meeting_id ?? '').replace(/[\s-]/g, '');
  const fromUrl = url?.pathname.match(/\/(?:j|w|wc\/join)\/(\d{9,12})(?:\/|$)/)?.[1] ?? '';
  const meetingNumber = /^\d{9,12}$/.test(saved) ? saved : fromUrl;
  if (!meetingNumber) return null;
  return { meetingNumber, passcode: url?.searchParams.get('pwd') ?? '' };
}

const b64url = (input: string | Buffer) => Buffer.from(input).toString('base64url');

/** Members only ever join as a participant. */
export const PARTICIPANT_ROLE = 0;
/**
 * The host role starts the class. It is only ever signed by /api/live/host, for the class's own instructor or an
 * admin (see live_class_sdk_host in the database). The instructor room passes the Zoom host's ZAK with it.
 */
export const HOST_ROLE = 1;
/** How long a join token lasts. Zoom's minimum is 30 minutes; a class is 40 minutes and the room opens 15 before. */
export const TOKEN_SECONDS = 60 * 60;

/**
 * Signs a Meeting SDK JWT (HS256) for one meeting: as a participant unless the caller asks for the host role.
 * `nowSeconds` is only for tests. `iat` is set 30 seconds back to allow for clock drift, as Zoom recommends.
 */
export function signMeetingToken(opts: { clientId: string; clientSecret: string; meetingNumber: string; nowSeconds?: number; role?: typeof PARTICIPANT_ROLE | typeof HOST_ROLE }): string {
  const { clientId, clientSecret, meetingNumber } = opts;
  if (!clientId || !clientSecret) throw new Error('Zoom Meeting SDK credentials are not set.');
  if (!/^\d{9,12}$/.test(meetingNumber)) throw new Error('Not a Zoom meeting number.');
  const role = opts.role === HOST_ROLE ? HOST_ROLE : PARTICIPANT_ROLE;
  const iat = Math.floor(opts.nowSeconds ?? Date.now() / 1000) - 30;
  const exp = iat + TOKEN_SECONDS;
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ appKey: clientId, sdkKey: clientId, mn: meetingNumber, role, iat, exp, tokenExp: exp }));
  const signature = createHmac('sha256', clientSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

/** Get a five-minute host token on demand, after the Club has authorized the instructor. */
export async function fetchZoomHostZak({ accountId, clientId, clientSecret, hostUser }: {
  accountId: string; clientId: string; clientSecret: string; hostUser: string;
}): Promise<string | null> {
  const options = { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000) } as const;
  const authorization = await fetch('https://zoom.us/oauth/token', {
    ...options,
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'account_credentials', account_id: accountId }),
  });
  if (!authorization.ok) {
    console.error('[live/host] Zoom OAuth token request failed', authorization.status);
    return null;
  }
  const authData = await authorization.json() as { access_token?: unknown } | null;
  if (typeof authData?.access_token !== 'string' || !authData.access_token) return null;

  const url = new URL(`https://api.zoom.us/v2/users/${encodeURIComponent(hostUser)}/token`);
  url.search = new URLSearchParams({ type: 'zak', ttl: '300' }).toString();
  const response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${authData.access_token}` } });
  if (!response.ok) {
    console.error('[live/host] Zoom host token request failed', response.status);
    return null;
  }
  const result = await response.json() as { token?: unknown } | null;
  return typeof result?.token === 'string' && result.token ? result.token : null;
}

/** The name shown to the instructor in the meeting: first name only, tidied, never an email address. */
export function meetingName(name: string | null | undefined, fallback = 'BAYSE member'): string {
  const clean = (name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  return clean && !clean.includes('@') ? clean : fallback;
}
