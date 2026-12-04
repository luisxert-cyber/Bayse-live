import { tx } from '@/lib/i18n/translate';

export const DURATIONS = {
  short: tx('15 min or less'),
  medium: tx('16–30 min'),
  long: tx('Over 30 min'),
} as const;

export type Duration = keyof typeof DURATIONS;
export type ClassKind = 'guided' | 'video';
export type ClassKey = `${ClassKind}:${string}`;

export type ClassEntry = {
  key: ClassKey;
  title: string;
  style: string;
  level: string;
  minutes: number;
  equipment: string[];
  instructor?: string;
  description?: string;
  image?: string;
  free: boolean;
};

type Filters = {
  query: string;
  duration: string;
  style: string;
  level: string;
  matOnly: boolean;
};

const normalise = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const durationOf = (minutes: number): Duration => minutes <= 15 ? 'short' : minutes <= 30 ? 'medium' : 'long';

export function filterClasses(entries: ClassEntry[], filters: Filters) {
  const words = normalise(filters.query.trim()).split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (filters.duration && durationOf(entry.minutes) !== filters.duration) return false;
    if (filters.style && entry.style !== filters.style) return false;
    if (filters.level && entry.level !== filters.level) return false;
    if (filters.matOnly && entry.equipment.some((item) => normalise(item.trim()) !== 'mat')) return false;
    if (!words.length) return true;
    const search = normalise([entry.title, entry.style, entry.level, entry.instructor, entry.description, ...entry.equipment].join(' '));
    return words.every((word) => search.includes(word));
  });
}

export function parseClassKey(value: string) {
  const match = /^(guided|video):([a-z0-9-]{1,150})$/.exec(value);
  return match ? { kind: match[1] as ClassKind, slug: match[2] } : null;
}

export function classHref(key: ClassKey) {
  const [kind, slug] = key.split(':');
  return kind === 'video' ? `/train/video/${slug}` : `/train/${slug}`;
}
