// Pounds and euros. English is priced in pounds; Spanish, German, French, Italian and Dutch are priced in
// euros (owner decision, 4 Dec 2026: £1 = €1.20, rounded to tidy prices). Pure, so it is unit-tested.
//
// What is actually charged is the Stripe Price mapped to a row in public.prices with the same currency;
// the amounts here are what the website shows, and tests/unit/currency.test.ts checks they match the
// database migration. Studio member prices exist in pounds only (the studios are in the UK).
import { STANDARD_PENCE, gbp, type BillingInterval, type SellablePlanKey } from './offer-math';
import { DROP_IN_PENCE } from '../live/drop-in';

export const CURRENCIES = ['gbp', 'eur'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (v: unknown): v is Currency => v === 'gbp' || v === 'eur';

/** Public online prices in euro cents. */
export const EURO_CENTS: Record<SellablePlanKey, Record<BillingInterval, number>> = {
  essential: { '28_days': 2399, year: 19900 },
  club: { '28_days': 4799, year: 39900 },
};

/** Public online prices in each currency's smallest unit (pence, cents). */
export const STANDARD_MINOR: Record<Currency, Record<SellablePlanKey, Record<BillingInterval, number>>> = { gbp: STANDARD_PENCE, eur: EURO_CENTS };

/** A single live class: £9.99 or €11.99. */
export const DROP_IN_MINOR: Record<Currency, number> = { gbp: DROP_IN_PENCE, eur: 1199 };

/** The currency a visitor is shown and charged, from the language they chose. English is pounds. */
export const currencyForLocale = (locale: string | null | undefined): Currency => (!locale || locale === 'en' ? 'gbp' : 'eur');

// How each language writes a euro amount: "23,99 €" in Spain, Germany, France and Italy, "€ 23,99" in the Netherlands.
const EURO_FORMAT: Record<string, string> = { en: 'en-IE', es: 'es-ES', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', nl: 'nl-NL' };

/**
 * An amount as people read it. Pounds are always written the UK way ("£39.99", "£339"), whatever the
 * language. Euros follow the language. Whole amounts drop the decimals.
 */
export function money(minor: number, currency: Currency = 'gbp', locale = 'en'): string {
  if (currency === 'gbp') return gbp(minor);
  const digits = minor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(EURO_FORMAT[locale] ?? 'en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(minor / 100);
}
