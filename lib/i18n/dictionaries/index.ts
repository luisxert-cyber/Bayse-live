import type { Locale } from '../config';
import type { Dictionary } from '../translate';
import { es } from './es';
import { de } from './de';
import { fr } from './fr';
import { it } from './it';
import { nl } from './nl';
import { tracking } from './tracking';
import { community } from './community';
import { programmes } from './programmes';
import { accountBookings } from './account-bookings';
import { diaryAndCheckins } from './diary-and-checkins';
import { communityNavigation } from './community-navigation';
import { barcode } from './barcode';
import { wearables } from './wearables';

export const DICTIONARIES: Record<Exclude<Locale, 'en'>, Dictionary> = {
  es: { ...es, ...tracking.es, ...community.es, ...programmes.es, ...accountBookings.es, ...diaryAndCheckins.es, ...communityNavigation.es, ...barcode.es, ...wearables.es },
  de: { ...de, ...tracking.de, ...community.de, ...programmes.de, ...accountBookings.de, ...diaryAndCheckins.de, ...communityNavigation.de, ...barcode.de, ...wearables.de },
  fr: { ...fr, ...tracking.fr, ...community.fr, ...programmes.fr, ...accountBookings.fr, ...diaryAndCheckins.fr, ...communityNavigation.fr, ...barcode.fr, ...wearables.fr },
  it: { ...it, ...tracking.it, ...community.it, ...programmes.it, ...accountBookings.it, ...diaryAndCheckins.it, ...communityNavigation.it, ...barcode.it, ...wearables.it },
  nl: { ...nl, ...tracking.nl, ...community.nl, ...programmes.nl, ...accountBookings.nl, ...diaryAndCheckins.nl, ...communityNavigation.nl, ...barcode.nl, ...wearables.nl },
};

/** The wording for a language, or null for English (the app's own wording is the English). */
export const dictionaryFor = (locale: Locale): Dictionary | null => (locale === 'en' ? null : DICTIONARIES[locale]);
