import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recentTraining } from '../../lib/daily/activity';

test('recent training sorts real timestamps and distinguishes live joins from workouts', () => {
  const now = new Date('2026-12-05T00:00:00Z');
  const workouts = [
    { key: 'video:test', at: '2026-12-04T22:00:00Z', minutes: 25 },
    { key: 'workout', at: '2026-12-04T23:15:00+02:00', minutes: 10 },
    { key: 'invalid', at: 'invalid', minutes: 1 },
  ];
  const live = [
    { at: '2026-12-04T22:30:00Z', minutes: 50 },
    { at: '2026-12-05T01:00:00Z', minutes: 40 },
  ];
  assert.deepEqual(recentTraining(workouts, live, now), [
    { kind: 'live', at: live[0].at },
    { kind: 'workout', at: workouts[0].at, key: 'video:test' },
    { kind: 'workout', at: workouts[1].at, key: 'workout' },
  ]);
});

test('recent training is empty without records and limits a busy history to six entries', () => {
  const now = new Date('2026-12-05T00:00:00Z');
  assert.deepEqual(recentTraining([], [], now), []);
  const workouts = Array.from({ length: 10 }, (_, n) => ({ key: `workout-${n}`, at: `2026-12-04T1${n}:00:00Z`, minutes: 10 }));
  assert.deepEqual(recentTraining(workouts, [], now).map((entry) => entry.kind === 'workout' && entry.key),
    ['workout-9', 'workout-8', 'workout-7', 'workout-6', 'workout-5', 'workout-4']);
});
