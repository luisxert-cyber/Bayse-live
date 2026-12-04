import { tx } from '@/lib/i18n/translate';
export const CLUB: Record<string, { label: string; icon: string }> = {
  padel: { label: tx('Padel Club'), icon: '🎾' }, walk: { label: tx('Walk Club'), icon: '🚶‍♀️' }, social: { label: tx('Social Club'), icon: '☕' },
};
export const LEVEL: Record<string, string> = { beginner: tx('Beginner friendly'), intermediate: tx('Intermediate'), advanced: tx('Advanced'), all: tx('All levels') };

export const PACE: Record<string, string> = { easy: tx('Easy'), steady: tx('Steady'), brisk: tx('Brisk') };
export const FORMAT: Record<string, string> = { doubles: tx('Doubles'), singles: tx('Singles'), americano: tx('Americano'), other: tx('Other') };

/** One-tap starting points for members. They fill the form; the member picks the date and place. */
export type Template = { key: string; kind: 'padel' | 'walk' | 'social'; title: string; time: string; capacity?: number; level?: string; padel_format?: string; distance_km?: number; pace?: string; description: string; weekday?: number };
export const TEMPLATES: Template[] = [
  { key: 'padel-saturday', kind: 'padel', title: tx('Saturday morning padel'), time: '10:00', capacity: 4, level: 'beginner', padel_format: 'doubles', weekday: 6, description: tx('Friendly doubles, beginners welcome. We book a court together and split the cost.') },
  { key: 'padel-americano', kind: 'padel', title: tx('Friday night Americano'), time: '19:00', capacity: 8, level: 'all', padel_format: 'americano', weekday: 5, description: tx('Rotating partners, short games, lots of laughs. Court cost shared.') },
  { key: 'walk-sunday', kind: 'walk', title: tx('Sunday morning walk'), time: '09:30', distance_km: 5, pace: 'easy', level: 'all', weekday: 7, description: tx('An easy 5 km and a chat. Coffee afterwards for anyone who fancies it.') },
  { key: 'walk-evening', kind: 'walk', title: tx('After-work walk'), time: '18:30', distance_km: 4, pace: 'steady', level: 'all', weekday: 3, description: tx('A steady loop to shake off the working day.') },
  { key: 'social-coffee', kind: 'social', title: tx('Coffee after the live class'), time: '10:00', level: 'all', weekday: 6, description: tx('Do the 9am live class at home, then meet for coffee and a catch-up.') },
  { key: 'social-brunch', kind: 'social', title: tx('Sunday brunch'), time: '11:00', capacity: 10, level: 'all', weekday: 7, description: tx('Brunch with BAYSE friends. Everyone pays for their own.') },
];
