import { CLUB, type Template } from './clubs';

const origin = 'https://community.local';

export function communityLocation(path: string) {
  const fallback = new URL('/community', origin);
  if (!path.startsWith('/community')) return fallback;
  const url = new URL(path, origin);
  return url.origin === origin && /^\/community(?:\/[a-z\d-]+)*\/?$/.test(url.pathname) ? url : fallback;
}

export function circleQuery(value: unknown) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : '';
}

export function clubKind(value: unknown) {
  return typeof value === 'string' && Object.hasOwn(CLUB, value) ? value as Template['kind'] : null;
}

export function communityHref(path: string, search: Record<string, string | null> = {}, hash?: string) {
  const url = communityLocation(path);
  url.searchParams.delete('e');
  url.searchParams.delete('ok');
  for (const [key, value] of Object.entries(search)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (hash !== undefined) url.hash = hash;
  return url.pathname + url.search + url.hash;
}
