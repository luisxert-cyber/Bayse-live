// Unit tests for the languages (Spanish, German, French, Italian, Dutch). Pure logic only. Run: npm run test:unit
// The important one: every phrase the app asks to be translated must exist in all five languages, so a
// new English sentence cannot quietly ship untranslated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES, TRANSLATED, LOCALE_NAMES, HTML_LANG, OG_LOCALE, isLocale, asksForLanguage, isPublicPage, localePath, preferredLocale, splitLocale, CHOOSE_LANGUAGE } from '../../lib/i18n/config';
import { makeT } from '../../lib/i18n/translate';
import { DICTIONARIES } from '../../lib/i18n/dictionaries';
import { FAQS, TIERS, STUDIO_NOTE, BILLING } from '../../lib/site/offer';
import { INTERVAL_LABEL, ANNUAL_OFFER, ANNUAL_SAVING_NOTE, STANDARD_PENCE, planCta } from '../../lib/billing/offer-math';
import { PITCH } from '../../lib/live/membership-pitch';
import { planCtaText } from '../../lib/billing/offer-text';
import { AVAILABLE, EXERCISES, WORKOUTS } from '../../lib/workouts/catalog';
import { READY, buildWorkout } from '../../lib/workouts/builder';
import { OPEN_STAGE_PROGRAMMES, STAGE_WORKOUTS, stageSchedule } from '../../lib/workouts/stages';
import { classWords, localClass, moveWords } from '../../lib/workouts/wording';
import { RECIPES } from '../../lib/nourish/recipes';

const sourceFiles = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return path.includes(join('lib', 'i18n', 'dictionaries')) ? [] : sourceFiles(path);
  return /\.tsx?$/.test(name) ? [path] : [];
});

/** Every English phrase passed to t('…') anywhere in the app, plus wording kept in lists (the questions and answers). */
function phrasesInUse(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of ['app', 'components', 'lib'].flatMap(sourceFiles)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/(?<![\w.])t[rx]?\('((?:[^'\\]|\\.)*)'/g)) { const phrase = m[1].replace(/\\(.)/g, '$1'); if (!found.has(phrase)) found.set(phrase, file); }
  }
  for (const f of FAQS) for (const text of [f.q, f.a]) if (!found.has(text)) found.set(text, 'lib/site/offer.ts (FAQS)');
  // The membership cards: what each plan includes, the billing labels and the single-class comparison.
  const membership = [...TIERS.flatMap((tier) => [tier.tagline, tier.bestFor, ...tier.items, tier.highlight, tier.studioHighlight, tier.studioPrice]),
    ...Object.values(INTERVAL_LABEL), ANNUAL_OFFER, ANNUAL_SAVING_NOTE, STUDIO_NOTE, BILLING, PITCH.maths, PITCH.perClass];
  for (const text of membership) if (text && !text.startsWith('£') && !found.has(text)) found.set(text, 'membership wording (lib/site/offer.ts, lib/billing/offer-math.ts, lib/live/membership-pitch.ts)');
  return found;
}
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('every phrase the app translates exists in all five languages', () => {
  const phrases = phrasesInUse();
  assert.ok(phrases.size > 50, 'the scan should find the phrases on the home page, header, menu and footer');
  for (const code of TRANSLATED) {
    const missing = [...phrases].filter(([english]) => !DICTIONARIES[code][english]?.trim()).map(([english, file]) => `${english}  (${file})`);
    assert.deepEqual(missing, [], `${LOCALE_NAMES[code]} is missing translations`);
  }
});

test('translations keep the fill-in words, and no dictionary holds a phrase the app no longer uses', () => {
  const phrases = phrasesInUse();
  for (const code of TRANSLATED) {
    for (const [english, translated] of Object.entries(DICTIONARIES[code])) {
      assert.equal(placeholders(translated), placeholders(english), `${code}: fill-in words differ for "${english}"`);
      assert.ok(phrases.has(english), `${code}: "${english}" is not used anywhere in the app`);
    }
  }
});

test('t() translates, fills in the numbers and falls back to English', () => {
  const es = makeT(DICTIONARIES.es);
  assert.equal(es('Pricing'), 'Precios');
  assert.equal(es('Unlimited live classes: up to {n} a week', { n: 27 }), 'Clases en directo ilimitadas: hasta 27 a la semana');
  assert.equal(es('A sentence nobody has translated yet'), 'A sentence nobody has translated yet');
  const en = makeT(null);
  assert.equal(en('Unlimited live classes: up to {n} a week', { n: 27 }), 'Unlimited live classes: up to 27 a week');
  assert.equal(en('Keeps {unknown} as written', { n: 1 }), 'Keeps {unknown} as written');
});

test('language addresses: /es/pricing is the Spanish pricing page', () => {
  assert.deepEqual(splitLocale('/es/pricing'), { locale: 'es', path: '/pricing' });
  assert.deepEqual(splitLocale('/de'), { locale: 'de', path: '/' });
  assert.deepEqual(splitLocale('/nl/blog/a-post'), { locale: 'nl', path: '/blog/a-post' });
  // Not languages: ordinary pages, English (which has no prefix), and pages that merely start with the same letters.
  for (const path of ['/', '/pricing', '/en/pricing', '/r/abc', '/item', '/essentials', '/frame', '/pt/pricing']) assert.deepEqual(splitLocale(path), { locale: null, path });
});

test('links: public pages carry the language, sign-up and the member area do not', () => {
  assert.equal(localePath('es', '/'), '/es');
  assert.equal(localePath('fr', '/pricing'), '/fr/pricing');
  assert.equal(localePath('it', '/#studios'), '/it/#studios');
  assert.equal(localePath('de', '/blog/a-post'), '/de/blog/a-post');
  for (const path of ['/start/welcome', '/sign-in', '/today', '/join', '/admin', '/api/stripe/webhook', '/staff', 'https://www.baysereformerpilates.com']) {
    assert.equal(localePath('es', path), path);
    assert.equal(isPublicPage(path), false);
  }
  for (const path of ['/', '/pricing', '/the-community', '/blog/a-post']) assert.equal(localePath('en', path), path);
});

test('six languages, each with a name and the codes search engines read', () => {
  assert.deepEqual([...LOCALES], ['en', 'es', 'de', 'fr', 'it', 'nl']);
  for (const code of LOCALES) assert.ok(LOCALE_NAMES[code] && HTML_LANG[code] && OG_LOCALE[code]);
  assert.ok(isLocale('nl') && !isLocale('pt') && !isLocale(undefined));
});

test('the language offered first to a new visitor is the one their phone or computer is set to', () => {
  assert.equal(preferredLocale('es-ES,es;q=0.9,en;q=0.8'), 'es');
  assert.equal(preferredLocale('de-AT'), 'de');
  assert.equal(preferredLocale('fr-CA, fr;q=0.9'), 'fr');
  assert.equal(preferredLocale('nl-BE,nl;q=0.8,fr;q=0.6'), 'nl');
  assert.equal(preferredLocale('IT'), 'it');
  // English first means English, even if a translated language comes later in the list.
  assert.equal(preferredLocale('en-GB,en;q=0.9,es;q=0.8'), 'en');
  // The weights decide, not the order written.
  assert.equal(preferredLocale('en;q=0.5, de;q=0.9'), 'de');
  // A language the Club does not have falls through to the next one the browser accepts.
  assert.equal(preferredLocale('pt-BR,pt;q=0.9,es;q=0.6,en;q=0.5'), 'es');
  assert.equal(preferredLocale('pl,sv;q=0.8'), null);
  // Refused languages (q=0) and missing or empty headers.
  assert.equal(preferredLocale('es;q=0,en'), 'en');
  for (const none of [null, undefined, '', '*']) assert.equal(preferredLocale(none), null);
});

test('a new visitor is asked to choose a language on the website and at sign-up, nowhere else', () => {
  for (const path of ['/', '/pricing', '/blog/a-post', '/start/welcome', '/join', '/sign-in']) assert.equal(asksForLanguage(path), true, path);
  for (const path of ['/today', '/live/room/abc', '/admin', '/staff', '/teach', '/api/me', '/auth/link', '/book/abc', '/r/abc']) assert.equal(asksForLanguage(path), false, path);
  for (const code of LOCALES) assert.ok(CHOOSE_LANGUAGE[code]);
});

test('the plan button and its price line read the same in English as planCta, and are translated', () => {
  const en = makeT(null), de = makeT(DICTIONARIES.de);
  for (const plan of ['essential', 'club'] as const) for (const interval of ['28_days', 'year'] as const) for (const trial of [7, 0]) {
    const name = plan === 'club' ? 'BAYSE Inner Circle' : 'BAYSE Foundation', pence = STANDARD_PENCE[plan][interval];
    assert.deepEqual(planCtaText(en, name, pence, interval, trial), planCta(name, pence, interval, trial));
    const german = planCtaText(de, name, pence, interval, trial);
    assert.notEqual(german.button, planCta(name, pence, interval, trial).button);
    assert.notEqual(german.line, planCta(name, pence, interval, trial).line);
  }
  assert.equal(planCtaText(de, 'BAYSE Inner Circle', 3999, '28_days', 7).line, '7 Tage gratis, danach £39.99 alle 28 Tage');
});

// Wording kept in lists away from the screens: the moves members can play, classes, programmes and recipes.
// If someone changes the English of one of these, or opens a new move or class, this says which lines need translating.
test('every playable move, class, programme and recipe is in every language', () => {
  const need = new Set<string>();
  const add = (...lines: (string | undefined)[]) => lines.forEach((line) => { if (line) need.add(line); });
  const classes = [...WORKOUTS, ...READY, ...STAGE_WORKOUTS];
  for (const key of new Set([...Object.keys(AVAILABLE), ...classes.flatMap((w) => w.blocks.map((b) => b.ex))])) add(EXERCISES[key].name, EXERCISES[key].cue, EXERCISES[key].easier);
  for (const w of classes) { add(w.name, w.focus, w.level, w.week ? w.week.summary : w.made ? w.made.blurb : w.summary, ...(w.made?.uses ?? [])); for (const b of w.blocks) add(b.cue, b.easier); }
  for (const p of OPEN_STAGE_PROGRAMMES) { add(p.tagline, p.about, p.note, ...(p.adapt ?? []), ...(p.stop ?? [])); }
  for (const r of RECIPES) add(r.name, ...r.ingredients, ...r.steps);
  for (const code of TRANSLATED) {
    const missing = [...need].filter((line) => !(line in DICTIONARIES[code]));
    assert.deepEqual(missing, [], `${LOCALE_NAMES[code]} is missing ${missing.length} lines of class, move or recipe wording. Add them to lib/i18n/content.ts and the dictionary.`);
  }
});

test('class wording reads exactly as written in English, and changes in another language', () => {
  const en = makeT(null), es = makeT(DICTIONARIES.es);
  const built = buildWorkout({ areas: ['core', 'glutes'], minutes: 15, level: 2, avoid: [], seed: 3, style: 'mat', equipment: [] });
  const week3 = stageSchedule(OPEN_STAGE_PROGRAMMES[0])[2].sessions[0];
  for (const w of [WORKOUTS[0], READY[0], READY[READY.length - 1], built, week3, ...STAGE_WORKOUTS]) {
    assert.deepEqual(classWords(w, en), { name: w.name, summary: w.summary, focus: w.focus }, w.key);
    assert.deepEqual(localClass(w, en), w, w.key);
    assert.notEqual(classWords(w, es).summary, w.summary, w.key);
  }
  assert.equal(classWords(built, es).name, 'Pilates en esterilla: Core + Glúteos y piernas');
  const cat = moveWords(EXERCISES.catcow, es);
  assert.equal(cat.name, 'Gato-vaca');
  assert.notEqual(cat.cue, EXERCISES.catcow.cue);
  // Week labels and details are translated too
  const plan = stageSchedule(OPEN_STAGE_PROGRAMMES[0]), planEs = stageSchedule(OPEN_STAGE_PROGRAMMES[0], es);
  assert.equal(plan[0].label, 'Learn the moves');
  assert.equal(planEs[0].label, 'Aprende los movimientos');
});
