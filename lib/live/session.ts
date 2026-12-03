// A live class "session" is one class on one date. Its id is the class id and the UK date joined by an
// underscore, e.g. 0b9c…-…_2026-12-03. Safe in a URL and safe to show: it holds nothing private.
// Pure logic (no React, no database) so it can be unit tested and used in the browser and on the server.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type LiveSession = { classId: string; date: string };

export const sessionId = (classId: string, date: string) => `${classId}_${date}`;

/** The class id and date from a session id, or null when it is not one (wrong shape, impossible date). */
export function parseSessionId(value: unknown): LiveSession | null {
  if (typeof value !== 'string' || value.length !== 47) return null;
  const [classId, date, extra] = value.split('_');
  if (extra !== undefined || !classId || !date || !UUID.test(classId) || !DATE.test(date)) return null;
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return null;
  return { classId, date };
}

export const roomPath = (classId: string, date: string) => `/live/room/${sessionId(classId, date)}`;
/** Where a member lands after leaving a class: the same room address, showing the finish screen. */
export const donePath = (session: string) => `/live/room/${session}?done=1`;
/** The instructor's room for a class (start and teach it, with the class chat), and the chat on its own for staff. */
export const hostPath = (classId: string, date: string) => `/live/host/${sessionId(classId, date)}`;

/** One message in a class chat, as the app shows it. */
export type ChatMessage = { id: string; body: string; from_bayse: boolean; author: string; mine: boolean; created_at: string };

/** Why a member cannot join, as sent by /api/live/join. The room page turns each into a clear message. */
export type JoinRefusal =
  | 'signed_out' | 'no_account' | 'device_limit' | 'health_check' | 'bad_request'
  | 'not_entitled' | 'not_booked' | 'not_running' | 'not_open' | 'finished' | 'no_meeting' | 'unavailable';

export const REFUSAL_TEXT: Record<JoinRefusal, { title: string; body: string }> = {
  signed_out: { title: 'Please sign in', body: 'Your sign-in has run out. Sign in again and come back to join.' },
  no_account: { title: 'Finish creating your account', body: 'Add your email and password first, then book and join.' },
  device_limit: { title: 'This membership is in use on another device', body: 'Choose which device to keep, then come back to join.' },
  health_check: { title: 'Health check needed', body: 'Please complete your health check and agreement before joining a class.' },
  bad_request: { title: 'We could not find that class', body: 'Go back to Live and open the class from your bookings.' },
  not_entitled: { title: 'Live classes come with BAYSE Inner Circle', body: 'Join BAYSE Inner Circle to book any live class, or book this class on its own.' },
  not_booked: { title: 'Book this class first', body: 'You need a booking for this class to join. Book it on the Live tab, then tap Join live class.' },
  not_running: { title: 'This class is not running', body: 'It has been cancelled or is not on the timetable for that day.' },
  not_open: { title: 'The room is not open yet', body: 'You can join from 15 minutes before the class starts.' },
  finished: { title: 'This class has finished', body: 'Pick your next class on the Live tab.' },
  no_meeting: { title: 'This class is not ready yet', body: 'The room for this class has not been set up. Please try again in a few minutes.' },
  unavailable: { title: 'Live classes are unavailable right now', body: 'We could not open the room. Please try again in a moment.' },
};

/** Why an instructor cannot open the room, as sent by /api/live/host. */
export type HostRefusal = 'signed_out' | 'bad_request' | 'not_yours' | 'not_running' | 'not_open' | 'finished' | 'no_meeting' | 'unavailable';

/** How long before the start an instructor can open the room, and how long after the end it stays open to them. */
export const HOST_EARLY_MINUTES = 30;
export const HOST_LATE_MINUTES = 15;

export const HOST_REFUSAL_TEXT: Record<HostRefusal, { title: string; body: string }> = {
  signed_out: { title: 'Please sign in', body: 'Your sign-in has run out. Sign in again and come back to start the class.' },
  bad_request: { title: 'We could not find that class', body: 'Go back to My classes and open the class from there.' },
  not_yours: { title: 'This is not one of your classes', body: 'Only the instructor BAYSE has put on this class can start it. Speak to the BAYSE team if that should be you.' },
  not_running: { title: 'This class is not running', body: 'It has been cancelled or is not on the timetable for that day.' },
  not_open: { title: 'It is a little early', body: `You can open the room from ${HOST_EARLY_MINUTES} minutes before the class starts.` },
  finished: { title: 'This class has finished', body: 'The room for this class has closed.' },
  no_meeting: { title: 'This class has no meeting yet', body: 'Ask the BAYSE team to add the Zoom meeting for this class in the back office, then try again.' },
  unavailable: { title: 'The room could not be opened', body: 'Try again in a moment. If it keeps happening, open the class in Zoom instead.' },
};
