# Online membership, annual billing and single live classes

Owner brief, 3 December 2026. This replaces the three-plan offer. Later the same day the single class was set at £9.99 (first built at £14.99) and Inner Circle's live classes are described as unlimited.

## The offer

| Offer | Every 28 days | Annual | Access |
| --- | --- | --- | --- |
| BAYSE Foundation | £19.99 | £169 | Workout builder and The BAYSE Club community |
| BAYSE Inner Circle | £39.99 | £339 | Everything in Foundation, plus unlimited live classes, on-demand classes, home Reformer, a personal plan, programmes, nutrition and progress |
| Single online live class | £9.99 once | – | One place in the selected class |

- **Annual** is a yearly subscription paid in one charge. 13 payments at the every-28-days rate come to £259.87 and £519.87, so annual saves £90.87 and £180.87 (about 4.2 months). The calendar-month equivalents are £14.08 and £28.25, with the full price billed yearly. The sums live in `lib/billing/offer-math.ts` and are unit-tested.
- **Free trial.** 7 days, once per account, across both tiers and both intervals. A single class is charged up front and does not use the trial (trial history is counted from subscriptions only).
- **Studio members.** Unchanged: Foundation included, Inner Circle at the studio price, every 28 days. There is no annual studio price, so the billing switch is not shown to a verified studio member and the server refuses the standard annual price for them (`checkoutRule` → `use_studio_price`).
- **BAYSE Black is not sold.** `plans.sellable = false` and its prices are `active = false`. The plan row, the price rows and their `stripe_price_id` are kept, so an existing Black subscription is still recognised by the webhook, keeps its entitlements and private-session credits, and shows in account billing as a legacy membership. Nothing is deleted.
- **Private 1-to-1s** are not part of a membership. The standalone booking (£44.99 for 40 minutes) is a separate build.

- **Order on the website (owner, 3 Dec 2026).** Every 28 days is shown first and selected to begin with, then Annual. Below the memberships is **Pay as you go**: the single live class, shown while `single_class_sales` is on. The home page and the pricing page use the same block (`components/site/PricingChooser.tsx`).

## Where each rule is enforced

| Rule | Where |
| --- | --- |
| Only Foundation and Inner Circle can be bought | `createMembershipCheckout` (`app/join/actions.ts`): the plan must be `isSellablePlan` (plan key **and** `plans.sellable`) and the price `active` |
| Old Black links | `/join?price=<black price>` and `/join?plan=coaching` redirect to `/pricing`, signed in or not |
| No switching onto Black in the Stripe portal | `lib/billing/portal.ts` builds the portal configuration from the prices on sale; Black and studio prices are never in it |
| Price shown = amount charged | A Stripe price id is only saved in Admin → Plans and prices if Stripe's amount, currency and interval match the row; checkout checks again |
| One trial, one membership | Checkout refuses an account with a running membership, reuses the account's Stripe Customer, hands back an open checkout for the same price and closes one for a different price. The webhook ends a second free-trial subscription if two were finished at once (`endDuplicateTrial`), and logs anything that has already been charged for review |
| Annual cancellation | Ends with the year already paid for; a further year is never charged to cover notice (`lib/billing/cancel.ts`) |
| Switching billing interval | Through the existing subscription management path, the Stripe customer portal ("Switch to annual" on You → Membership opens it on the update step) |
| Account billing amount and date | Stripe's preview of the next invoice, falling back to BAYSE's record (`lib/billing/next-payment.ts`) |

## Single live class

Sales are behind the `single_class_sales` feature flag (off until BAYSE switches it on).

1. **Choose.** The website timetable (`/live-classes#book-a-class`) and the Live tab list classes by date with **Book this live class · £9.99**. Members whose plan includes live classes see their normal Book button instead.
2. **Pay.** `/book/<session>` remembers the class through sign-in or account creation, then `/live/book/<session>` opens a one-time £9.99 GBP Stripe Checkout inside the app. The server creates a `live_class_purchases` row for that account, class and date (`live_class_purchase_start`), using the same booking rules as member bookings (`live_class_booking_block`: running that day, inside the two-week window, not finished). A returning buyer gets their booking, or the same open checkout back.
3. **Confirm.** Only Stripe confirms payment: `checkout.session.completed` and `checkout.session.async_payment_succeeded` (signed), plus the return page asking Stripe directly. All of them call `live_class_purchase_fulfil`, which locks the purchase, checks the amount and currency against the server's record, and is safe to repeat. `checkout.session.expired` and `…async_payment_failed` close an unpaid purchase.
4. **Join.** A paid purchase creates a normal booking marked `drop_in`. `live_class_access(class, date)` lets the buyer into that class on that date only (room, chat, rating), with the existing 15-minute join window. Access ends when the class finishes.
5. **Membership prompt.** Someone booking single classes (never a member) is shown what Inner Circle adds and how the prices compare, from `lib/live/membership-pitch.ts`: on the payment page, on their booking before and after the class, on the Live tab and on the finish screen. The sums follow the prices (4 single classes are £39.96; Inner Circle is £39.99 every 28 days with unlimited live classes; three a week is £3.33 a class). The button is **Try Inner Circle free for 7 days** (never had a membership) or **Explore Inner Circle** (trial used), linking to `/join?plan=club&billing=year`.

Refunds use the existing manual process: a payment that cannot be given a place (class cancelled by BAYSE, payment settled after the class was over, wrong amount, paid twice) is marked `refund_due` and listed on Admin → Live classes. Refund it in Stripe; `charge.refunded` marks it refunded and gives up the place.

Live classes have no class-size limit, so no seat is held during checkout. If a limit is ever added it belongs in `live_class_booking_block`, which both booking paths already share.

## Release

Nothing in this change touches Stripe, the database or live settings by itself. In order:

1. **Stripe (test mode first, then live), account "Bayse Education & Hot Mat".** On the existing *BAYSE Foundation* and *BAYSE Inner Circle* products add one recurring price each: GBP, billing period **yearly**, £169.00 and £339.00, same tax behaviour as their 28-day prices. Leave the existing 28-day and Black prices as they are (do not archive Black prices while any Black subscription is running).
2. **Stripe webhook.** Add these events to the existing endpoint (`/api/stripe/webhook`): `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. It already receives `checkout.session.completed`, the `customer.subscription.*` events, `invoice.paid`, `invoice.payment_failed` and `charge.refunded`.
3. **Stripe customer portal.** Nothing to set up if the app's key may manage portal configurations: the app creates one limited to the prices on sale. If the key is restricted, either allow *Customer portal: write* and *Prices: read*, or create a configuration by hand (plan switching between the four Foundation and Inner Circle standard prices only) and set `STRIPE_PORTAL_CONFIGURATION`. Either way, check the account's **default** portal configuration does not offer Black.
4. **Database, before the deploy goes live:** apply `20261204000100_annual_billing_black_retired.sql`, then `20261204000200_single_live_class.sql`. Both only add things the current site ignores, except that the first takes Black off sale straight away (the current join page stops listing it).
5. **Deploy** this branch through the normal Netlify release.
6. **Map the yearly prices.** Admin → Plans and prices: paste each yearly Stripe price id on its "a year" row. Until then the annual option shows "Available soon" and only every 28 days can be bought. The id is refused if the amount or interval does not match.
7. **Switch on single classes.** Admin → Feature flags → `single_class_sales` (typed confirmation, like `live_billing`). Until it is on, nobody can start a single-class purchase, the website shows no single-class buttons and the pricing page has no single-class link. Switching it off later stops new sales; places already paid for still work.
8. **Check.** Run the "Payments check" workflow (it expects four prices to open the payment form and no Black), then one real annual trial and one single class end to end.

Netlify environment: no new variable is required. Existing names used: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, and the Zoom names for joining. Optional: `STRIPE_PORTAL_CONFIGURATION` (a `bpc_…` id, not a secret). Values stay in Netlify; none are in this repository.

## Not in this change

- Standalone private 1-to-1 booking at £44.99 (separate build).
- A paid single-class booking uses the same Resend confirmation workflow as a membership booking once the `member_emails` flag is enabled. A timed class reminder still needs the scheduled email job described in `docs/known-issues.md`.
- Single-class income in the back office revenue KPIs (Reports count subscriptions only).
- A "refund" button in the back office: refunds are made in Stripe, as for 1-to-1s.
