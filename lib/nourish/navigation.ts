import { TAG_LABELS } from './recipes';

export function recipeOrigin(value: string | undefined) {
  return value === 'plan' || value === 'saved' || (value && Object.hasOwn(TAG_LABELS, value)) ? value : null;
}

export function recipeReturn(origin: string | null) {
  if (origin === 'plan' || origin === 'saved') return `/nourish?tab=${origin}`;
  return origin ? `/nourish?tag=${origin}` : '/nourish';
}

export function nourishRedirect(back: string, result?: 'error' | 'ingredients' | 'logged') {
  const local = 'https://nourish.local';
  const fallback = new URL('/nourish', local);
  let destination = fallback;
  if (back.startsWith('/nourish')) {
    try {
      const parsed = new URL(back, local);
      if (parsed.origin === local && /^\/nourish(?:\/[a-z0-9-]+)?$/.test(parsed.pathname)) destination = parsed;
    } catch { /* Use the Nourish home page for an invalid path. */ }
  }
  destination.searchParams.delete('e');
  destination.searchParams.delete('ok');
  if (result === 'error') destination.searchParams.set('e', '1');
  else if (result) destination.searchParams.set('ok', result);
  return destination.pathname + destination.search + destination.hash;
}
