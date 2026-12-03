import 'server-only';
import { headers } from 'next/headers';
import { CHOSEN_HEADER, DEFAULT_LOCALE, LANGUAGES_LIVE, LOCALE_HEADER, PATH_HEADER, asksForLanguage, isLocale, localePath, preferredLocale, type Locale } from './config';
import { dictionaryFor } from './dictionaries';
import { makeT } from './translate';

/** The language for this request, worked out by the middleware (address first, then the remembered choice). */
export async function getLocale(): Promise<Locale> {
  const v = (await headers()).get(LOCALE_HEADER);
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** The page address without the language at the front, e.g. '/pricing' for '/es/pricing'. */
export async function getPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) || '/';
}

/** For server pages: `const { t, l, locale } = await getI18n()`. t translates wording, l puts the language on a link. */
export async function getI18n() {
  const locale = await getLocale();
  const t = makeT(dictionaryFor(locale));
  const l = (href: string) => localePath(locale, href);
  return { locale, t, l };
}

/**
 * Whether to ask this visitor to choose a language, and which one to offer first (the one their phone or
 * computer is set to). Only once the languages are launched, only for someone who has not chosen yet, and
 * only on the website and the first steps of sign-up.
 */
export async function languageQuestion(): Promise<{ ask: boolean; suggested: Locale }> {
  const h = await headers();
  const ask = LANGUAGES_LIVE && h.get(CHOSEN_HEADER) === '0' && asksForLanguage(h.get(PATH_HEADER) || '/');
  return { ask, suggested: preferredLocale(h.get('accept-language')) ?? DEFAULT_LOCALE };
}
