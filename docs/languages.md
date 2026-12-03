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
- **Wording kept in lists** (the questions and answers in `lib/site/offer.ts`) is translated where it is shown, with `t(f.q)`.
  The test checks those too, so changing a price in an answer means updating its five translations.
- **Safety net.** `tests/unit/i18n.test.ts` fails the build if any `t('…')` phrase is missing in any language.
- **Choosing a language.** A new visitor's first screen asks them to choose a language (`LanguageChooser`). The
  language their phone or computer is set to is offered first, but they make the choice; nobody is moved
  automatically. It is asked once, on the website and the first steps of sign-up, and only once `LANGUAGES_LIVE`
  is on. The choice is remembered and can be changed from the menu or the footer.
- **Switch.** `LANGUAGES_LIVE` in `lib/i18n/config.ts` is **off**. While off, the language picker is hidden and the
  translated pages are kept out of search results. They can still be opened by typing the address, to check the work.

## Progress

| Stage | What | Status |
| --- | --- | --- |
| 1 | Foundation, header, menu, footer, home page wording | Live (hidden) |
| 2a | Home page: on demand intro, features heading, questions, reviews, "anywhere", studio finder, free class window | Live (hidden) |
| 2b | Home page: pricing chooser, the six features, trial window; "choose your language" first screen | Built, in review |
| 2b-2 | Home page: class library and phone tour | Not started |
| 2c | The other public pages | Not started |
| 3 | Sign-up, plan questionnaire, payment and sign-in screens | Not started |
| 4 | Member area (Today, Train, Live, Community, Nourish, You) and the live class room | Not started |
| 5 | Content held in the database (programmes, class names, recipes), emails, legal pages | Not started |
| 6 | Search: sitemap and language links for each page, translated page titles; then switch `LANGUAGES_LIVE` on | Not started |

Not decided yet: prices are shown in pounds in every language. The staff back office stays in English.
