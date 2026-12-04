# Languages

The Club is being translated into Spanish, German, French, Italian and Dutch. English is the original.
Live classes stay in English.

## How it works

- **Addresses.** Public pages have an address per language: `/es/pricing`, `/de/pricing`, and so on. English keeps the
  plain address (`/pricing`). The middleware takes the language off the front and serves the normal page, telling it
  which language to write in. Sign-up, payment and the member area keep one address and follow the language the
  visitor last chose (remembered in the `bayse_lang` cookie).
- **Wording.** The English sentence is the key. In a server page: `const { t, l } = await getI18n()`, then
  `t('Start my 7-day free trial')` for wording and `l('/pricing')` for links. In a client component: `useI18n()`.
  Numbers go in curly brackets: `t('Up to {n} live classes per week', { n })`.
- **Dictionaries.** One file per language in `lib/i18n/dictionaries/`. Anything missing shows in English.
- **Wording kept in lists** is marked where it is written with `tx('…')` and translated where it is shown: either
  `t(value)`, or `localise(LIST, t, WORDS)` for a whole list at once (see `app/features/page.tsx`). Numbers and prices go in
  `{curly brackets}` and are filled from `WORDS`, so a price change never needs the translations touching.
- **Class names, programme names and feature names** (Strong & Sculpt, BAYSE Begin, Inner Circle, Circles) are product
  names and stay in English.
- **Safety net.** `tests/unit/i18n.test.ts` fails the build if any `t('…')` phrase is missing in any language.
- **Choosing a language.** A new visitor's first screen asks them to choose a language (`LanguageChooser`). The
  language their phone or computer is set to is offered first, but they make the choice; nobody is moved
  automatically. It is asked once, on the website and the first steps of sign-up, and only once `LANGUAGES_LIVE`
  is on. The choice is remembered and can be changed from the globe button in the header (`HeaderLanguage`), the
  menu or the footer.
- **Switch.** `LANGUAGES_LIVE` in `lib/i18n/config.ts` is **on** (launched 4 Dec 2026 on the owner's say-so, before
  the member area, emails, blog and legal pages were translated: those show in English until their stage is done).
  Setting it to `false` hides the language pickers and the first-screen question again.
- **Tests.** The site tests start as a visitor who has already chosen English (the `bayse_lang` cookie, set in the
  Playwright configs), so the first-screen question does not sit over the page. `languages` tests in
  `tests/e2e/live-site.spec.ts` cover the question itself and the header on small phones in every language.

## Progress

| Stage | What | Status |
| --- | --- | --- |
| 1 | Foundation, header, menu, footer, home page wording | Live |
| 2a | Home page: on demand intro, features heading, questions, reviews, "anywhere", studio finder, free class window | Live |
| 2b | Home page: pricing chooser, the six features, trial window, class library, phone tour; "choose your language" first screen | Live |
| 2c | Public pages: pricing, features, community, who it's for, free trial, live classes, classes, programmes, instructors, reformer, benefits, questions, workout builder preview | Live |
| 2d | Legal pages (terms, privacy, community guidelines): each language is a translation in `components/legal`, with a note that the English version applies. Not checked by a lawyer | Live |
| 2e | Instructor profile pages (what an instructor writes about herself stays as written; 1-to-1 prices stay in pounds) | Live |
| 2f | Blog (about 14,000 words and three new posts a week, English only for now; listed once in the sitemap) | Not started, waiting for the owner's decision |
| 3 | Sign-up, plan questionnaire, health check and agreement, choosing and paying for a membership (Stripe's own form follows the language too), confirmation, sign-in, password reset, device limit | Live. The translated health and safety agreement has not been checked by a lawyer; programme names and descriptions on the recommendation screen come from the database and stay English until stage 5 |
| 4a | Member area: bottom tabs, live countdown bar, trial banner, install prompt, Today (with the daily suggestion), You (bookings, membership and billing, cancel, 1-to-1s, progress, devices, health, personalise, privacy). Membership money shows in the currency the member pays in | Live |
| 4b | Member area: Live tab and booking a single class (times written the way each language writes them, single-class price and the Inner Circle comparison in the member's currency), Train (class lists, programmes, move library, workout builder and player controls) | Live. Move names, spoken cues and class names stay English |
<<<<<<< HEAD
| 4c | Member area: Community (feed, chat, Circles, Clubs, Together, privacy, reporting) and Nourish (recipe lists, weekly plan, food diary, shopping list, goals) | Built, in review. What members write, and recipe names, ingredients and steps, stay as written |
| 4d | The live class room, and My coach (BAYSE Black only) | Not started |
| 5 | Class, move and recipe wording: the moves members can play (names, cues, easier options), pregnancy and postnatal cues, class names and summaries, programme pages, week labels, and the recipes (names, ingredients, steps). Listed in `lib/i18n/content.ts`, put together by `lib/workouts/wording.ts`, checked by `tests/unit/i18n.test.ts`. The player speaks cues with the device's voice in the member's language; the recorded voice is English only | Live |
| 5b | Still English: moves with no demo clip yet (they cannot be played), live class and programme names held in the database, emails (the app sends none yet; sign-in emails are set in Supabase) | Not started |
=======
| 4c | Member area: Community (feed, chat, Circles, Clubs, Together, privacy, reporting) and Nourish (recipe lists, weekly plan, food diary, shopping list, goals) | Live. What members write, and recipe names, ingredients and steps, stay as written |
| 4d | The live class room: lobby, waiting screens, the reasons someone cannot join, problems connecting, class chat, reactions and the end-of-class screen (with the Inner Circle sums in the member's currency) | Built, in review. English keeps its full sets of light-hearted waiting lines; the other languages use a short translated set. The video controls inside the picture are Zoom's own |
| 4e | My coach (BAYSE Black only, no longer sold) | Not started |
| 5 | Content held in the database (programmes, class names, recipes), emails, legal pages | Not started |
>>>>>>> origin/main
| 6 | Search: language links for each page, translated page titles, and the sitemap lists each translated page in every language (pages still in English only are on the `ENGLISH_ONLY` list in `app/sitemap.ts`) | Live. `LANGUAGES_LIVE` switched on 4 Dec 2026 |

The staff back office stays in English.

## Euro prices

English is priced in pounds. Spanish, German, French, Italian and Dutch are priced in euros (decided 4 Dec 2026:
£1 = €1.20, rounded to tidy prices).

| | Pounds | Euros |
| --- | --- | --- |
| Foundation, every 28 days | £19.99 | €23.99 |
| Foundation, a year | £169 | €199 |
| Inner Circle, every 28 days | £39.99 | €47.99 |
| Inner Circle, a year | £339 | €399 |
| Single live class | £9.99 | €11.99 |

- The amounts live in `lib/billing/currency.ts`. `money()` writes an amount the way each language does ("47,99 €").
- The payment step only offers prices in the member's own currency, so nobody is shown the same membership twice.
- Studio member prices are pounds only, so a verified studio member always sees pounds.
- What is charged is always the Stripe price mapped to the row in `public.prices`, checked for amount and currency.

### To switch euro payments on (needs the owner's go-ahead, in this order)

1. Publish the code (safe by itself: with no euro rows in the database nothing changes).
2. Apply `supabase/migrations/20261204000400_euro_prices.sql` to the live database. It only adds (four price rows and one
   function); nothing existing is changed or removed.
3. Create four euro prices in the live BAYSE Club Stripe account (the "Bayse Education & Hot Mat" account only) and
   map each one in Admin → Plans and prices. A price whose amount, currency or interval does not match is refused.
4. Buy one euro membership and one euro single class with a real card, then cancel and refund them.

### Pounds on purpose

- Studio member prices and the studio memberships themselves (£99 and £148) are pounds everywhere.
- Private 1-to-1 sessions are shown and charged in pounds only (`lib/billing/sessions.ts`).
- Back office reports add up pence and cents as if they were one currency (to fix when euro sales are worth reporting).
