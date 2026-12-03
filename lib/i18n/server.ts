import 'server-only';
import { headers } from 'next/headers';
import { DEFAULT_LOCALE, LOCALE_HEADER, PATH_HEADER, isLocale, localePath, type Locale } from './config';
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
