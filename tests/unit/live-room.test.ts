// Unit tests for the branded live class room: the class clock, the video size and which Zoom view a screen gets.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomClock, stageSize, wantsEmbeddedView, EMBEDDED_MIN_WIDTH, isHoldingScreen, holdingText, zoomFailure } from '../../lib/live/room';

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

test('holding screen: spotted from the wording on the video provider\'s own waiting screens, and nothing else', () => {
  // What a member saw on 3 Dec 2026 before the instructor had started the meeting.
  assert.equal(isHoldingScreen('MEETING ROOM Luis BAYSE Live · Sun 9am · Slow Flow & Mobility This is a recurring meeting Waiting for the host to start the meeting. Leave'), true);
  assert.equal(isHoldingScreen('Waiting for the host\n   to start this meeting'), true);
  assert.equal(isHoldingScreen('Please wait, the meeting host will let you in soon.'), true);
  assert.equal(isHoldingScreen('Host has joined. We\u2019ve let them know you\u2019re here.'), true);
  assert.equal(isHoldingScreen('Meeting has not started'), true);
  // In class, or nothing on screen yet.
  assert.equal(isHoldingScreen('Mute Stop Video Chat Leave'), false);
  assert.equal(isHoldingScreen('Are we waiting for anyone? Please wait for me!'), false);
  assert.equal(isHoldingScreen(''), false);
  assert.equal(isHoldingScreen(null), false);
});

test('waiting screen wording: a countdown before the start, a calm line after it', () => {
  assert.deepEqual(holdingText(roomClock(START - 6 * 60_000, START, END), 'Emma'), { title: 'Class starts in 06:00', body: 'Emma will open the room shortly. Stay here and you will go straight in.' });
  assert.equal(holdingText(roomClock(START + 60_000, START, END), 'Emma').title, 'Your instructor Emma is setting up the room');
  assert.equal(holdingText(roomClock(START + 60_000, START, END), null).title, 'Your instructor is setting up the room');
  assert.equal(holdingText(roomClock(END, START, END), 'Emma').title, 'This class has finished');
});

test('zoom failure: code and message made safe, and a refused sign-in is recognised', () => {
  assert.deepEqual(zoomFailure({ errorCode: 3706, errorMessage: 'Token error', method: 'join' }), { code: '3706', method: 'join', message: 'Token error', token: true });
  assert.equal(zoomFailure({ errorCode: 3712, errorMessage: 'Signature is invalid.' }).token, true);
  assert.equal(zoomFailure({ errorCode: 3008, errorMessage: 'The meeting has not started' }).token, false);
  assert.deepEqual(zoomFailure(undefined), { code: 'unknown', method: '', message: '', token: false });
  const messy = zoomFailure({ errorCode: '<1>', errorMessage: 'a\n<b>"x"</b>' + 'y'.repeat(300) });
  assert.equal(messy.code, '1');
  assert.ok(messy.message.length <= 120 && !/[<>"\n]/.test(messy.message));
});
