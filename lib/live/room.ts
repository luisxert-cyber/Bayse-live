// The live class room page: which Zoom view to use, how big the video is, and what the class clock says.
// Pure logic only (no React, no database) so it can be unit tested.
import { countdownText } from '../daily/countdown';

/**
 * Zoom has two ways to show a meeting on a web page:
 * - Component View: the video sits inside our own BAYSE page. Zoom supports it on desktop browsers only.
 * - Client View: Zoom takes over the whole window. This is the one Zoom supports on phones and tablets.
 * So the branded room with the video inside it is for laptops and desktops (a wide window with a mouse or
 * trackpad), and phones and tablets keep the full-window view.
 */
export const EMBEDDED_MIN_WIDTH = 1024;
export const wantsEmbeddedView = (windowWidth: number, finePointer: boolean): boolean => finePointer && windowWidth >= EMBEDDED_MIN_WIDTH;

/** Room Zoom's own toolbar needs under the video, and the gap we leave around it. */
const TOOLBAR_PX = 120;
const GUTTER_PX = 32;
const MIN_VIDEO = { width: 480, height: 270 };

/** The largest 16:9 video that fits the stage, leaving room for Zoom's toolbar. Whole pixels. */
export function stageSize(stageWidth: number, stageHeight: number): { width: number; height: number } {
  const maxWidth = Math.max(MIN_VIDEO.width, Math.floor(stageWidth) - GUTTER_PX);
  const maxHeight = Math.max(MIN_VIDEO.height, Math.floor(stageHeight) - TOOLBAR_PX);
  const width = Math.floor(Math.min(maxWidth, (maxHeight * 16) / 9));
  return { width, height: Math.floor((width * 9) / 16) };
}

export type RoomClock = {
  phase: 'before' | 'on' | 'finished';
  /** Short label for the clock: "Starts in", "Time left" or "Finished". */
  label: string;
  /** The ticking part, e.g. "04:12". Empty once the class has finished. */
  value: string;
  /** How far through the class we are, 0 to 1. */
  progress: number;
};

/** What the clock in the room header shows at a given moment. */
export function roomClock(nowMs: number, startsMs: number, endsMs: number): RoomClock {
  if (nowMs >= endsMs) return { phase: 'finished', label: 'Finished', value: '', progress: 1 };
  if (nowMs < startsMs) return { phase: 'before', label: 'Starts in', value: countdownText(startsMs - nowMs), progress: 0 };
  const length = Math.max(1, endsMs - startsMs);
  return { phase: 'on', label: 'Time left', value: countdownText(endsMs - nowMs), progress: Math.min(1, Math.max(0, (nowMs - startsMs) / length)) };
}

/**
 * The sentences Zoom shows on its own holding screens: the instructor has not started the meeting yet, or
 * members are being let in from a waiting room. Those screens carry Zoom's branding, so while one is showing
 * the room keeps the BAYSE waiting screen on top (the meeting carries on connecting underneath and goes in by
 * itself once the instructor starts). Whole sentences only, so an ordinary chat message cannot trigger it.
 * Zoom can reword these in a new SDK version: check this still works whenever SDK_VERSION changes.
 */
const HOLDING_SENTENCES = [
  /waiting for (the )?host to start (the|this) (meeting|webinar)/i,
  /(the )?meeting has not started/i,
  /please wait,? (the )?(meeting )?host will let you in soon/i,
  /the host will let you in soon/i,
  /host has joined\. we(\u2019|')ve let them know you(\u2019|')re here/i,
];

/** True while the text on Zoom's screen says the member is being held outside the class. */
export function isHoldingScreen(text: string | null | undefined): boolean {
  if (!text) return false;
  const tidy = text.replace(/\s+/g, ' ');
  return HOLDING_SENTENCES.some((re) => re.test(tidy));
}

/** What the BAYSE waiting screen says while the instructor has not opened the room. */
export function holdingText(clock: RoomClock, instructorFirstName: string | null): { title: string; body: string } {
  if (clock.phase === 'finished') return { title: 'This class has finished', body: 'The room did not open for this class. Head back to Live for your next one.' };
  const who = instructorFirstName || 'Your instructor';
  if (clock.phase === 'before') return { title: `Class starts in ${clock.value}`, body: `${who} will open the room shortly. Stay here and you will go straight in.` };
  return { title: instructorFirstName ? `Your instructor ${instructorFirstName} is setting up the room` : 'Your instructor is setting up the room', body: 'Stay here and you will go straight in. There is nothing you need to do.' };
}

/**
 * What Zoom said when a join or start failed, made safe to show and to log: short, plain characters only.
 * `token` is true when Zoom refused the sign-in itself (the signature or the host's access key), which is a
 * set-up problem on our side and not the person's browser or connection.
 */
export type ZoomFailure = { code: string; method: string; message: string; token: boolean };
const plain = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/[^\w .,:'()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export function zoomFailure(e: unknown): ZoomFailure {
  const o = (typeof e === 'object' && e !== null ? e : {}) as Record<string, unknown>;
  const message = plain(o.errorMessage ?? o.reason, 120);
  const code = plain(o.errorCode, 12) || 'unknown';
  return { code, method: plain(o.method ?? o.type, 40), message, token: /token|signature|zak/i.test(message) };
}
