import { tx } from '../i18n/translate';

// Shared shapes and labels for the live timetable (website and member app). Times are UK time.
export type TimetableClass = {
  id: string; weekday: number; starts_at: string; name: string; minutes: number; status: 'live' | 'coming_soon';
  level: string | null; equipment: 'none' | 'mat' | 'optional' | 'required'; equipment_detail: string | null;
  class_type: string | null; description: string | null; instructors: string[];
};

export const DAYS: string[] = [tx('Monday'), tx('Tuesday'), tx('Wednesday'), tx('Thursday'), tx('Friday'), tx('Saturday'), tx('Sunday')];
export const DAY_SHORT: string[] = [tx('Mon'), tx('Tue'), tx('Wed'), tx('Thu'), tx('Fri'), tx('Sat'), tx('Sun')];

export const EQUIPMENT_LABEL: Record<TimetableClass['equipment'], string> = {
  none: tx('No equipment'),
  mat: tx('Mat only'),
  optional: tx('Optional equipment'),
  required: tx('Equipment required'),
};
export const equipmentText = (c: Pick<TimetableClass, 'equipment' | 'equipment_detail'>) =>
  c.equipment_detail ?? (c.equipment === 'none' ? tx('No equipment: a clear, safe space') : c.equipment === 'mat' ? tx('Mat') : c.equipment === 'optional' ? tx('Mat. Light dumbbells or a band optional') : tx('Mat + light 1–2 kg dumbbells'));

/** "6:00 AM" style, as in the brief. */
export function clock(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
export const partOfDay = (t: string) => { const h = Number(t.slice(0, 2)); return h < 11 ? tx('Morning') : h < 14 ? tx('Lunchtime') : h < 17 ? tx('Afternoon') : tx('Evening'); };
