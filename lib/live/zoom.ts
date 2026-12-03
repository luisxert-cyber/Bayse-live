// Zoom Meeting SDK helpers for the server: read the meeting number and passcode from a saved Zoom link,
// and sign the short-lived token (JWT) the browser needs to join. Pure functions, unit tested.
// The Client Secret is passed in by the caller and never logged, returned or stored here.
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
 * admin (see live_class_sdk_host in the database). No ZAK token is needed because every class is hosted by the
 * same Zoom account the Meeting SDK app belongs to.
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

/** The name shown to the instructor in the meeting: first name only, tidied, never an email address. */
export function meetingName(name: string | null | undefined, fallback = 'BAYSE member'): string {
  const clean = (name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  return clean && !clean.includes('@') ? clean : fallback;
}
