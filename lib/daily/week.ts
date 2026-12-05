import { shiftDay, ukToday } from './day';
import type { Completion } from './progress';

export function trainingWeek(now: Date, completions: Completion[], liveDates: string[], bookedDates: string[]) {
  const today = ukToday(now);
  // Calculate weekdays from date-only values. UK midnight can fall on the previous UTC date in summer.
  const dayOfWeek = new Date(`${today}T00:00:00Z`).getUTCDay();
  const monday = shiftDay(today, -((dayOfWeek + 6) % 7));
  const counts = new Map<string, number>();
  const add = (day: string) => counts.set(day, (counts.get(day) ?? 0) + 1);
  for (const completion of completions) add(ukToday(new Date(completion.at)));
  for (const day of liveDates) add(day);
  const booked = new Set(bookedDates);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = shiftDay(monday, index);
    return { day, count: counts.get(day) ?? 0, booked: booked.has(day), today: day === today };
  });
  return { days, sessions: days.reduce((total, day) => total + day.count, 0) };
}
