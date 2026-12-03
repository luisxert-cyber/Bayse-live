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
