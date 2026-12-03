// Unit tests for embedded live classes: session ids, reading the meeting from a saved Zoom link,
// and the Meeting SDK join token. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { parseSessionId, sessionId, roomPath, REFUSAL_TEXT } from '../../lib/live/session';
import { meetingFromLink, meetingName, signMeetingToken, PARTICIPANT_ROLE, HOST_ROLE, TOKEN_SECONDS } from '../../lib/live/zoom';

const CLASS = '0b9c2f4e-6a1d-4c3b-9e2f-1a2b3c4d5e6f';

test('live session id: round trip, and the room address', () => {
  const id = sessionId(CLASS, '2026-12-03');
  assert.equal(id, `${CLASS}_2026-12-03`);
  assert.deepEqual(parseSessionId(id), { classId: CLASS, date: '2026-12-03' });
  assert.equal(roomPath(CLASS, '2026-12-03'), `/live/room/${CLASS}_2026-12-03`);
});

test('live session id: anything that is not a class and a real date is refused', () => {
  for (const bad of [null, undefined, 42, {}, '', CLASS, `${CLASS}_2026-13-01`, `${CLASS}_2026-02-30`, `${CLASS}_20261203`, `${CLASS}_2026-12-03_x`,
    `${CLASS.toUpperCase()}_2026-12-03`, `not-a-uuid_2026-12-03`, `${CLASS}_2026-12-03 `, `${CLASS}_2026-12-0%`, `../${CLASS}_2026-12-03`, `${CLASS}'; drop table x;--`]) {
    assert.equal(parseSessionId(bad), null, String(bad));
  }
});

test('zoom link: meeting number and passcode come from the saved link', () => {
  assert.deepEqual(meetingFromLink({ zoom_meeting_id: '86012345678', join_url: 'https://us06web.zoom.us/j/86012345678?pwd=AbC123xyz.1' }), { meetingNumber: '86012345678', passcode: 'AbC123xyz.1' });
  // The back office saves 'link' when it cannot read the number: fall back to the link itself.
  assert.deepEqual(meetingFromLink({ zoom_meeting_id: 'link', join_url: 'https://zoom.us/j/9876543210?pwd=p%2Bq&omn=1' }), { meetingNumber: '9876543210', passcode: 'p+q' });
  // Numbers typed with spaces or dashes; a meeting with no passcode.
  assert.deepEqual(meetingFromLink({ zoom_meeting_id: '860 1234 5678', join_url: 'https://zoom.us/j/86012345678' }), { meetingNumber: '86012345678', passcode: '' });
});

test('zoom link: only real Zoom links are used, and a class with no meeting gives nothing', () => {
  assert.equal(meetingFromLink({ zoom_meeting_id: 'link', join_url: 'https://evil.example/j/86012345678?pwd=x' }), null);
  assert.equal(meetingFromLink({ zoom_meeting_id: 'link', join_url: 'https://notzoom.us/j/86012345678?pwd=x' }), null);
  assert.equal(meetingFromLink({ zoom_meeting_id: 'link', join_url: 'http://zoom.us/j/86012345678?pwd=x' }), null);
  assert.equal(meetingFromLink({ zoom_meeting_id: null, join_url: null }), null);
  assert.equal(meetingFromLink({ zoom_meeting_id: 'link', join_url: 'not a url' }), null);
  // A passcode is never taken from a link that is not Zoom's, even when the number was saved separately.
  assert.deepEqual(meetingFromLink({ zoom_meeting_id: '86012345678', join_url: 'https://evil.example/?pwd=x' }), { meetingNumber: '86012345678', passcode: '' });
});

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

test('join token: HS256 Meeting SDK JWT, a participant by default, valid for an hour', () => {
  const now = 1_796_300_000;
  const token = signMeetingToken({ clientId: 'test_client_id', clientSecret: 'test_client_secret', meetingNumber: '86012345678', nowSeconds: now });
  const [h, p, sig, extra] = token.split('.');
  assert.equal(extra, undefined);
  assert.deepEqual(decode(h), { alg: 'HS256', typ: 'JWT' });
  const payload = decode(p);
  assert.equal(payload.appKey, 'test_client_id');
  assert.equal(payload.mn, '86012345678');
  assert.equal(payload.role, 0);
  assert.equal(PARTICIPANT_ROLE, 0);
  assert.equal(payload.iat, now - 30);
  assert.equal(payload.exp, now - 30 + TOKEN_SECONDS);
  assert.equal(payload.tokenExp, payload.exp);
  // Zoom's limits: at least 30 minutes, at most 48 hours.
  assert.ok(payload.exp - payload.iat >= 1800 && payload.exp - payload.iat <= 48 * 3600);
  // Signed with the Client Secret, which is not in the token.
  assert.equal(sig, createHmac('sha256', 'test_client_secret').update(`${h}.${p}`).digest('base64url'));
  assert.ok(!token.includes('test_client_secret') && !JSON.stringify(payload).includes('test_client_secret'));
  assert.notEqual(sig, createHmac('sha256', 'another_secret').update(`${h}.${p}`).digest('base64url'));
});

test('join token: refuses to sign without credentials or for something that is not a meeting number', () => {
  assert.throws(() => signMeetingToken({ clientId: '', clientSecret: 's', meetingNumber: '86012345678' }));
  assert.throws(() => signMeetingToken({ clientId: 'c', clientSecret: '', meetingNumber: '86012345678' }));
  for (const mn of ['', 'link', '123', '86012345678; role=1', '8601234567890123']) assert.throws(() => signMeetingToken({ clientId: 'c', clientSecret: 's', meetingNumber: mn }), mn);
  // Left to itself it signs a participant. The host role has to be asked for (see the host token test below).
  assert.equal(decode(signMeetingToken({ clientId: 'c', clientSecret: 's', meetingNumber: '86012345678' }).split('.')[1]).role, 0);
});

test('meeting name: first name only, never an email address or markup', () => {
  assert.equal(meetingName('  Amy '), 'Amy');
  assert.equal(meetingName('amy@example.com'), 'BAYSE member');
  assert.equal(meetingName(null), 'BAYSE member');
  assert.equal(meetingName('<b>Amy</b>'), 'bAmy/b');
  assert.equal(meetingName('x'.repeat(80)).length, 40);
});

test('every refusal has a message for the member', () => {
  for (const [reason, text] of Object.entries(REFUSAL_TEXT)) assert.ok(text.title.length > 5 && text.body.length > 10, reason);
});

test('host token: role 1 only when asked for, and anything else stays a participant', () => {
  const base = { clientId: 'test_client_id', clientSecret: 'test_client_secret', meetingNumber: '86012345678', nowSeconds: 1_796_300_000 };
  const role = (t: string) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString('utf8')).role;
  assert.equal(HOST_ROLE, 1);
  assert.equal(role(signMeetingToken({ ...base, role: HOST_ROLE })), 1);
  assert.equal(role(signMeetingToken(base)), 0);
  assert.equal(role(signMeetingToken({ ...base, role: PARTICIPANT_ROLE })), 0);
  // A value that is not one of the two roles can never become the host.
  assert.equal(role(signMeetingToken({ ...base, role: 5 as unknown as 1 })), 0);
  assert.equal(role(signMeetingToken({ ...base, role: '1' as unknown as 1 })), 0);
});

test('host name: falls back to BAYSE, never an email address', () => {
  assert.equal(meetingName('Steph', 'BAYSE'), 'Steph');
  assert.equal(meetingName('steph@example.com', 'BAYSE'), 'BAYSE');
  assert.equal(meetingName(null, 'BAYSE'), 'BAYSE');
});
