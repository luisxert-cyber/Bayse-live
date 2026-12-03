// Unit tests for the branded live class room: the class clock, the video size and which Zoom view a screen gets.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomClock, stageSize, wantsEmbeddedView, EMBEDDED_MIN_WIDTH, isHoldingScreen, holdingText } from '../../lib/live/room';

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

// The room's extras: reactions, shout-outs, the "in class" count and the finish screen summary.
import { BURST_MAX, burst, classSummary, hereLabel, isReaction, parseRoomState, QUICK_REPLIES, shareText } from '../../lib/live/extras';

test('room state: read field by field, with anything odd dropped', () => {
  assert.equal(parseRoomState(null), null);
  assert.equal(parseRoomState({ now: '2026-12-03T19:00:00Z', role: 'guest' }), null);
  const s = parseRoomState({ now: '2026-12-03T19:00:00Z', role: 'member', here: 7.9, pin: '  ', reactions: { heart: 3, thumbs: 9, fire: 400, clap: 0 }, shout: { id: 'a', body: 'Well done, Bea' }, suggestions: null });
  assert.deepEqual(s, { now: '2026-12-03T19:00:00Z', role: 'member', here: 7, pin: null, reactions: { heart: 3, fire: BURST_MAX }, shout: { id: 'a', body: 'Well done, Bea' }, suggestions: null });
  const b = parseRoomState({ now: 'x', role: 'bayse', suggestions: [{ about: 'u1', text: 'Welcome Bea, first live class' }, { about: 1 }] });
  assert.deepEqual(b?.suggestions, [{ about: 'u1', text: 'Welcome Bea, first live class' }]);
  assert.equal(b?.here, 0);
});

test('reactions: a mixed handful per check, never a flood', () => {
  assert.equal(isReaction('heart'), true);
  assert.equal(isReaction('thumbs'), false);
  assert.deepEqual(burst({}), []);
  assert.deepEqual(burst({ heart: 2, clap: 1 }), ['heart', 'clap', 'heart']);
  assert.equal(burst({ heart: 50, fire: 50, clap: 50 }).length, BURST_MAX);
});

test('in class count: members only hear about company, BAYSE always sees the number', () => {
  assert.equal(hereLabel(1, false), null);
  assert.equal(hereLabel(12, false), '12 in class with you');
  assert.equal(hereLabel(0, true), 'No one in yet');
  assert.equal(hereLabel(12, true), '12 in class');
});

test('finish screen: this class, this week and all time', () => {
  const now = new Date('2026-12-03T20:00:00Z'); // a Thursday
  const rows = [
    { class_date: '2026-11-20', joined_at: '2026-11-20T07:00:00Z' },
    { class_date: '2026-11-30', joined_at: '2026-11-30T19:00:00Z' }, // Monday of this week
    { class_date: '2026-12-03', joined_at: '2026-12-03T19:01:00Z' },
    { class_date: '2026-12-05', joined_at: null },
  ];
  assert.deepEqual(classSummary(rows, '2026-12-03', now), { joined: true, weekCount: 2, total: 3 });
  assert.deepEqual(classSummary(rows, '2026-12-05', now), { joined: false, weekCount: 2, total: 3 });
  assert.deepEqual(classSummary([], '2026-12-03', now), { joined: false, weekCount: 0, total: 0 });
});

test('quick replies and share text: short enough to send, and say what they should', () => {
  assert.ok(QUICK_REPLIES.length >= 8 && QUICK_REPLIES.every((l) => l.length <= 60 && !/zoom/i.test(l)));
  assert.equal(shareText('Slow Flow'), 'I just finished Slow Flow with The BAYSE Club.');
});
