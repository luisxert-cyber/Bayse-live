import type { Locale } from '../config';
import type { Dictionary } from '../translate';
import { es } from './es';
import { de } from './de';
import { fr } from './fr';
import { it } from './it';
import { nl } from './nl';
import { tracking } from './tracking';

export const DICTIONARIES: Record<Exclude<Locale, 'en'>, Dictionary> = {
  es: { ...es, ...tracking.es },
  de: { ...de, ...tracking.de },
  fr: { ...fr, ...tracking.fr },
  it: { ...it, ...tracking.it },
  nl: { ...nl, ...tracking.nl },
};

/** The wording for a language, or null for English (the app's own wording is the English). */
export const dictionaryFor = (locale: Locale): Dictionary | null => (locale === 'en' ? null : DICTIONARIES[locale]);
