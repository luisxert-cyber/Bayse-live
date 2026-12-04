// Languages. English is the original; every other language is a translation of it, looked up by the
// English wording (lib/i18n/translate.ts). A missing translation falls back to English, so a page that
// is only partly translated still reads properly. No server or browser APIs in here: the middleware,
// server pages, client components and the unit tests all read it.

export const LOCALES = ['en', 'es', 'de', 'fr', 'it', 'nl'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const TRANSLATED: Exclude<Locale, 'en'>[] = ['es', 'de', 'fr', 'it', 'nl'];

/** Each language written in its own language, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', es: 'Español', de: 'Deutsch', fr: 'Français', it: 'Italiano', nl: 'Nederlands' };
/** For <html lang> and the hreflang links search engines read. */
export const HTML_LANG: Record<Locale, string> = { en: 'en-GB', es: 'es', de: 'de', fr: 'fr', it: 'it', nl: 'nl' };
/** The language Stripe's payment form is shown in. */
export const STRIPE_LOCALE: Record<Locale, 'en-GB' | 'es' | 'de' | 'fr' | 'it' | 'nl'> = { en: 'en-GB', es: 'es', de: 'de', fr: 'fr', it: 'it', nl: 'nl' };
export const OG_LOCALE: Record<Locale, string> = { en: 'en_GB', es: 'es_ES', de: 'de_DE', fr: 'fr_FR', it: 'it_IT', nl: 'nl_NL' };

/**
 * On since 4 Dec 2026 (Luis: "Launch it"). While on: a new visitor is asked to choose a language, the language
 * button shows in the header, menu and footer, and the translated pages can be listed by search engines.
 * Set it to false to hide all of that again; the translated pages can then still be opened by typing their address.
 */
export const LANGUAGES_LIVE = true;

/** Set by the middleware on every request, so server pages know which language to write in. */
export const LOCALE_HEADER = 'x-bayse-locale';
/** The address the visitor asked for, without the language at the front (for canonical and hreflang links). */
export const PATH_HEADER = 'x-bayse-path';
/** '1' once the visitor has picked a language, '0' while they still need to be asked. */
export const CHOSEN_HEADER = 'x-bayse-language-chosen';
/** Remembers the language someone chose, so the member area (which has no language in its address) uses it too. */
export const LOCALE_COOKIE = 'bayse_lang';

export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && (LOCALES as readonly string[]).includes(v);

/** '/es/pricing' → { locale: 'es', path: '/pricing' }. An address with no language at the front gives locale null. */
export function splitLocale(pathname: string): { locale: Locale | null; path: string } {
  const m = /^\/([a-z]{2})(?=\/|$)/.exec(pathname);
  if (!m || m[1] === DEFAULT_LOCALE || !isLocale(m[1])) return { locale: null, path: pathname };
  return { locale: m[1], path: pathname.slice(3) || '/' };
}

// The public website: these pages have their own address in each language (/es/pricing), which is what
// search engines list. Sign-up, payment and the member area keep one address and follow the chosen language.
const PUBLIC_SECTIONS = new Set(['', 'pricing', 'features', 'the-community', 'who-its-for', 'free-trial', 'live-classes', 'classes',
  'programmes', 'instructors', 'reformer', 'benefits', 'blog', 'faq', 'try', 'terms', 'privacy', 'community-guidelines', 'clubs']);
export const isPublicPage = (path: string) => path.startsWith('/') && !path.startsWith('//') && PUBLIC_SECTIONS.has(path.split(/[/?#]/)[1] ?? '');

/** The address of a page in a language: localePath('es', '/pricing') → '/es/pricing'. English and non-public pages are unchanged. */
export function localePath(locale: Locale, href: string): string {
  if (locale === DEFAULT_LOCALE || !isPublicPage(href)) return href;
  return href === '/' ? `/${locale}` : `/${locale}${href}`;
}

/**
 * The language a new visitor's phone or computer is set to, offered first when they are asked to choose.
 * Read from the browser's Accept-Language header ("de-AT,de;q=0.9,en;q=0.8").
 * Works down the browser's list in order of preference and stops at the first language the Club has, English
 * included, so it is only a suggestion: the visitor still makes the choice. Returns null when nothing matches.
 */
export function preferredLocale(acceptLanguage: string | null | undefined): Locale | null {
  if (!acceptLanguage) return null;
  const wanted = acceptLanguage.split(',').map((part, order) => {
    const [tag, ...params] = part.trim().split(';');
    const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)?.[1]).find(Boolean);
    return { code: tag.trim().toLowerCase().split('-')[0], weight: q === undefined ? 1 : Number(q), order };
  }).filter((w) => w.code && w.weight > 0).sort((a, b) => b.weight - a.weight || a.order - b.order);
  for (const w of wanted) if (isLocale(w.code)) return w.code;
  return null;
}

// Where a new visitor is asked to choose a language: the public website and the first steps of signing up.
// Never the member area, the live class room or the staff back office.
const ASK_SECTIONS = new Set(['start', 'join', 'sign-in']);
export const asksForLanguage = (path: string) => isPublicPage(path) || ASK_SECTIONS.has(path.split(/[/?#]/)[1] ?? '');

/** "Choose your language", written in each language, for the first screen a new visitor sees. */
export const CHOOSE_LANGUAGE: Record<Locale, string> = {
  en: 'Choose your language', es: 'Elige tu idioma', de: 'Wähle deine Sprache', fr: 'Choisis ta langue', it: 'Scegli la tua lingua', nl: 'Kies je taal',
};
