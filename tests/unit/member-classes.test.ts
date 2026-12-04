import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterClasses, parseClassKey, classHref, type ClassEntry } from '../../lib/workouts/class-finder';
import { trainingWeek } from '../../lib/daily/week';
import { bookingCalendar } from '../../lib/live/calendar';

const classes: ClassEntry[] = [
  { key: 'guided:mat-flow', title: 'Mat Flow', style: 'Mat Pilates', level: 'Gentle', minutes: 15, equipment: ['Mat'], free: true },
  { key: 'video:studio-reformer', title: 'Studio Reformer', style: 'Reformer', level: 'Steady', minutes: 31, equipment: ['Reformer'], instructor: 'Léa Ruiz', free: false },
  { key: 'video:sculpt', title: 'Full Body Sculpt', style: 'Sculpt', level: 'Steady', minutes: 30, equipment: ['Light weights'], description: 'Works your arms and glutes', free: false },
];
const any = { query: '', duration: '', style: '', level: '', matOnly: false };

test('class filters combine, and search matches instructor and focus without accents', () => {
  assert.deepEqual(filterClasses(classes, { ...any, query: ' lea  reformer ', duration: 'long', level: 'Steady' }), [classes[1]]);
  assert.deepEqual(filterClasses(classes, { ...any, query: 'lea', matOnly: true }), []);
  assert.deepEqual(filterClasses(classes, { ...any, query: 'glutes', duration: 'medium', style: 'Sculpt' }), [classes[2]]);
  assert.deepEqual(filterClasses(classes, { ...any, duration: 'short', matOnly: true }), [classes[0]]);
  assert.deepEqual(filterClasses(classes, { ...any, style: 'Sculpt', level: 'Gentle' }), []);
});

test('class keys distinguish filmed and guided workouts and reject malformed paths', () => {
  assert.deepEqual(parseClassKey('video:mat-flow'), { kind: 'video', slug: 'mat-flow' });
  assert.equal(parseClassKey('guided:../mat-flow'), null);
  assert.equal(parseClassKey('live:mat-flow'), null);
  assert.equal(classHref('guided:mat-flow'), '/train/mat-flow');
  assert.equal(classHref('video:mat-flow'), '/train/video/mat-flow');
});

test('weekly progress uses UK midnight, counts multiple sessions and keeps bookings separate', () => {
  const now = new Date('2026-07-12T23:45:00Z'); // Monday 13 July in the UK
  const completions = [
    { key: 'old', at: '2026-07-12T22:59:59Z', minutes: 12 },
    { key: 'new', at: '2026-07-12T23:10:00Z', minutes: 15 },
    { key: 'another', at: '2026-07-12T23:30:00Z', minutes: 8 },
  ];
  const week = trainingWeek(now, completions, ['2026-07-13'], ['2026-07-14']);
  assert.deepEqual(week.days[0], { day: '2026-07-13', today: true, count: 3, booked: false });
  assert.deepEqual(week.days[1], { day: '2026-07-14', today: false, count: 0, booked: true });
  assert.equal(week.sessions, 3);
});

test('calendar passes use UTC times, stable IDs and folded UTF-8 titles', () => {
  const title = 'Équilibre, mobilité; ' + 'é'.repeat(49);
  const event = bookingCalendar({
    id: 'class-2026-07-13',
    title,
    begins: new Date('2026-07-13T19:00:00+01:00'),
    minutes: 40,
    description: 'Join through BAYSE\nMy bookings',
    url: 'https://www.thebayseclub.com/live#bookings',
  }, new Date('2026-07-13T10:00:00Z'));
  const unfolded = event.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('UID:class-2026-07-13@thebayseclub.com\r\n'));
  assert.ok(unfolded.includes('DTSTART:20260713T180000Z\r\nDTEND:20260713T184000Z\r\n'));
  assert.ok(unfolded.includes('SUMMARY:Équilibre\\, mobilité\\; ' + 'é'.repeat(49) + '\r\n'));
  assert.ok(unfolded.includes('DESCRIPTION:Join through BAYSE\\nMy bookings\r\n'));
  assert.ok(event.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
});
