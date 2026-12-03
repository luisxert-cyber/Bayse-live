// Unit tests for pounds and euros. Pure logic only. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CURRENCIES, DROP_IN_MINOR, EURO_CENTS, STANDARD_MINOR, currencyForLocale, isCurrency, money } from '../../lib/billing/currency';
import { STANDARD_PENCE, annualSaving, gbp, planCta } from '../../lib/billing/offer-math';
import { planCtaText } from '../../lib/billing/offer-text';
import { DICTIONARIES } from '../../lib/i18n/dictionaries';
import { makeT } from '../../lib/i18n/translate';
import { LOCALES } from '../../lib/i18n/config';
import { FAQS, TIERS } from '../../lib/site/offer';
import { PITCH } from '../../lib/live/membership-pitch';

// Languages put different kinds of space between the number and the € sign: compare with plain spaces.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

test('English is priced in pounds, the five other languages in euros', () => {
  assert.equal(currencyForLocale('en'), 'gbp');
  for (const code of LOCALES.filter((c) => c !== 'en')) assert.equal(currencyForLocale(code), 'eur', code);
  for (const none of [null, undefined, '']) assert.equal(currencyForLocale(none), 'gbp');
  assert.deepEqual([...CURRENCIES], ['gbp', 'eur']);
  assert.ok(isCurrency('eur') && isCurrency('gbp') && !isCurrency('usd') && !isCurrency('EUR') && !isCurrency(null));
});

test('euro prices are the agreed ones: £1 = €1.20, rounded to tidy prices', () => {
  assert.deepEqual(EURO_CENTS, { essential: { '28_days': 2399, year: 19900 }, club: { '28_days': 4799, year: 39900 } });
  assert.equal(DROP_IN_MINOR.eur, 1199);
  assert.equal(DROP_IN_MINOR.gbp, 999);
  assert.equal(STANDARD_MINOR.gbp, STANDARD_PENCE);
  // Every 28-day price and the single class are exactly the pound price at 1.20, to the cent.
  for (const plan of ['essential', 'club'] as const) assert.equal(EURO_CENTS[plan]['28_days'], Math.round(STANDARD_PENCE[plan]['28_days'] * 1.2));
  assert.equal(DROP_IN_MINOR.eur, Math.round(DROP_IN_MINOR.gbp * 1.2));
  // Annual prices are rounded down to a tidy figure, never above the straight conversion, and still save money.
  for (const plan of ['essential', 'club'] as const) {
    assert.ok(EURO_CENTS[plan].year <= STANDARD_PENCE[plan].year * 1.2);
    assert.ok(EURO_CENTS[plan].year >= STANDARD_PENCE[plan].year * 1.15);
    assert.ok(annualSaving(EURO_CENTS[plan]['28_days'], EURO_CENTS[plan].year) > 0);
  }
});

test('the euro prices in the database migration are the ones the website shows', () => {
  const sql = readFileSync('supabase/migrations/20261204000400_euro_prices.sql', 'utf8');
  for (const plan of ['essential', 'club'] as const) for (const interval of ['28_days', 'year'] as const) {
    assert.ok(sql.includes(`('${plan}', '${interval}', ${EURO_CENTS[plan][interval]})`), `${plan} ${interval}`);
  }
  assert.match(sql, /'eur', 7, 'standard'/);
  assert.match(sql, /x\.currency = 'eur'/);
});

test('amounts read the way each language writes them', () => {
  // Pounds are always written the UK way, whatever the language.
  for (const code of LOCALES) assert.equal(money(3999, 'gbp', code), '£39.99');
  assert.equal(money(33900, 'gbp'), gbp(33900));
  assert.equal(money(4799, 'eur', 'en'), '€47.99');
  assert.equal(plain(money(4799, 'eur', 'es')), '47,99 €');
  assert.equal(plain(money(4799, 'eur', 'de')), '47,99 €');
  assert.equal(plain(money(4799, 'eur', 'fr')), '47,99 €');
  assert.equal(plain(money(4799, 'eur', 'it')), '47,99 €');
  assert.equal(plain(money(4799, 'eur', 'nl')), '€ 47,99');
  // Whole amounts drop the decimals.
  assert.equal(plain(money(39900, 'eur', 'de')), '399 €');
  assert.equal(plain(money(19900, 'eur', 'nl')), '€ 199');
});

test('the price line beside a plan button names the euro amount, and pounds are unchanged', () => {
  const de = makeT(DICTIONARIES.de);
  const euros = (minor: number) => money(minor, 'eur', 'de');
  assert.equal(plain(planCtaText(de, 'BAYSE Inner Circle', EURO_CENTS.club['28_days'], '28_days', 7, euros).line), '7 Tage gratis, danach 47,99 € alle 28 Tage');
  assert.equal(plain(planCta('BAYSE Inner Circle', EURO_CENTS.club.year, 'year', 0, euros).line), '399 € due today, then billed yearly');
  assert.equal(planCta('BAYSE Inner Circle', 3999, '28_days', 7).line, '7 days free, then £39.99 billed every 28 days');
});

test('wording built from prices on the website reads in pounds exactly as it always has', () => {
  const en = makeT(null), P = STANDARD_PENCE;
  const club = TIERS.find((tier) => tier.key === 'club')!;
  assert.equal(en('The full BAYSE Club for {price} a day', { price: gbp(Math.round(P.club['28_days'] / 28)) }), club.highlight);
  const n = Math.floor(P.club['28_days'] / DROP_IN_MINOR.gbp);
  assert.equal(en('{n} single classes come to {total}. Inner Circle is {price} every 28 days, with unlimited live classes.', { n, total: gbp(n * DROP_IN_MINOR.gbp), price: gbp(P.club['28_days']) }), PITCH.maths);
  assert.equal(en('Take three live classes a week and each one works out at {price}.', { price: gbp(Math.round(P.club['28_days'] / 12)) }), PITCH.perClass);
  const yearly = FAQS.find((f) => f.q === 'Can I pay once a year?')!;
  assert.equal(en('Yes. Foundation is {foundation} a year and Inner Circle is {inner} a year, each paid in one go. Against 13 payments at the every-28-days rate that saves {savingFoundation} and {savingInner}.',
    { foundation: gbp(P.essential.year), inner: gbp(P.club.year), savingFoundation: gbp(annualSaving(P.essential['28_days'], P.essential.year)), savingInner: gbp(annualSaving(P.club['28_days'], P.club.year)) }), yearly.a);
});
