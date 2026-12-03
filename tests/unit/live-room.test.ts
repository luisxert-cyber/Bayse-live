// Unit tests for the branded live class room: the class clock, the video size and which Zoom view a screen gets.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomClock, stageSize, wantsEmbeddedView, EMBEDDED_MIN_WIDTH } from '../../lib/live/room';

const START = Date.UTC(2026, 11, 3, 14, 30);
const END = START + 45 * 60_000;

test('room clock: counts down to the start, then counts down the class, then says finished', () => {
  assert.deepEqual(roomClock(START - 4 * 60_000 - 12_000, START, END), { phase: 'before', label: 'Starts in', value: '04:12', progress: 0 });
  assert.deepEqual(roomClock(START, START, END), { phase: 'on', label: 'Time left', value: '45:00', progress: 0 });
  const mid = roomClock(START + 15 * 60_000, START, END);
  assert.equal(mid.value, '30:00');
  assert.ok(Math.abs(mid.progress - 1 / 3) < 1e-9);
  assert.deepEqual(roomClock(END, START, END), { phase: 'finished', label: 'Finished', value: '', progress: 1 });
  assert.equal(roomClock(END + 60_000, START, END).phase, 'finished');
});

test('video size: the largest 16:9 that fits, with room for the Zoom toolbar, never tiny', () => {
  const big = stageSize(1280, 700);
  assert.deepEqual(big, { width: 1031, height: 579 });
  assert.ok(big.height + 120 <= 700 && big.width + 32 <= 1280);
  const wide = stageSize(1000, 2000);
  assert.deepEqual(wide, { width: 968, height: 544 });
  assert.deepEqual(stageSize(300, 200), { width: 480, height: 270 });
});

test('which view: video inside the page on laptops and desktops only', () => {
  assert.equal(wantsEmbeddedView(1440, true), true);
  assert.equal(wantsEmbeddedView(EMBEDDED_MIN_WIDTH, true), true);
  assert.equal(wantsEmbeddedView(EMBEDDED_MIN_WIDTH - 1, true), false);
  assert.equal(wantsEmbeddedView(1366, false), false); // a tablet on its side: touch only
  assert.equal(wantsEmbeddedView(390, false), false); // a phone
});
