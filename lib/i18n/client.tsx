'use client';
// The same t() and l() for client components. The root layout hands the language and its wording down once.
import { createContext, useContext, useMemo } from 'react';
import { DEFAULT_LOCALE, localePath, type Locale } from './config';
import { makeT, type Dictionary, type Translate } from './translate';

type I18n = { locale: Locale; t: Translate; l: (href: string) => string };
const english: I18n = { locale: DEFAULT_LOCALE, t: makeT(null), l: (href) => href };
const I18nContext = createContext<I18n>(english);

export function I18nProvider({ locale, dictionary, children }: { locale: Locale; dictionary: Dictionary | null; children: React.ReactNode }) {
  const value = useMemo<I18n>(() => ({ locale, t: makeT(dictionary), l: (href) => localePath(locale, href) }), [locale, dictionary]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
