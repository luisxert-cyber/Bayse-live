import type { LiveJoin } from './game';
import type { Completion } from './progress';

type Activity =
  | { kind: 'workout'; at: string; key: string }
  | { kind: 'live'; at: string };

export function recentTraining(workouts: Completion[], live: LiveJoin[], now = new Date()): Activity[] {
  const events: Activity[] = [
    ...workouts.map(({ at, key }) => ({ kind: 'workout' as const, at, key })),
    ...live.map(({ at }) => ({ kind: 'live' as const, at })),
  ];
  return events
    .map((event) => ({ event, time: Date.parse(event.at) }))
    .filter(({ time }) => Number.isFinite(time) && time <= now.getTime())
    .sort((a, b) => b.time - a.time)
    .slice(0, 6)
    .map(({ event }) => event);
}
