# Integrations

## Stripe (built, test mode)

- Free trial: 7 days, card required, nothing taken. It is a Stripe trial on the membership the member chooses: the card is saved as the commitment and the first payment is taken on day 8 unless they cancel. One trial per account; anyone coming back after a previous membership pays from day one.
- Joining, in the app: after creating an account the member lands on `/join` (pick a membership), then Stripe embedded Checkout on the same screen: card, Apple Pay, Google Pay and promotion codes (the studio-member 100%-off codes). `createMembershipCheckout` creates the session. `/join/done` confirms the session with Stripe and switches access on.
- Apple Pay and Google Pay need the site's domain added in Stripe → Settings → Payment method domains (live mode covers sandboxes too). Nothing to host; Stripe does the Apple verification.
- Webhook: `POST /api/stripe/webhook`. Verifies the signature, stores each event id once (`stripe_events`), and upserts `subscriptions`. Handles `checkout.session.completed`, `checkout.session.async_payment_succeeded|async_payment_failed|expired` (single live classes), `customer.subscription.created|updated|deleted|paused|resumed`, `invoice.paid`, `invoice.payment_failed` and `charge.refunded`. Failures return 500 so Stripe retries; the error is saved on the event row.
- BAYSE Black (no longer sold; existing members only): each paid invoice (`invoice.paid`) adds one private-session credit, once per invoice.
- Single live class: a one-time £9.99 Checkout. The booking is made only from Stripe's confirmation, through `live_class_purchase_fulfil` (repeat-safe, amount and currency checked). See [membership-offer.md](membership-offer.md).
- Customer Portal: `openBillingPortal` for card changes, invoices and cancellation. Cancellation is never blocked.
- To connect: paste each plan's Stripe price id in Admin → Plans and prices; set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (and `SUPABASE_SERVICE_ROLE_KEY`) in Netlify; point a Stripe webhook at `https://<site>/api/stripe/webhook` with the events above. Keys, price ids and webhook must all come from the same Stripe account and mode.
- Live mode is refused in code until the `live_billing` flag is switched on.

## Supabase Auth (built)

- Email and password, magic links, password reset, email confirmation.
- **Anonymous sign-ins must be switched on** (Authentication → Sign In / Providers → Anonymous) for onboarding to save answers before an account exists.
- Redirect URLs to allow: `https://<site>/auth/callback`, and `http://localhost:3000/auth/callback` for development.
- Apple and Google sign-in: parked, as agreed.

## Mux (Phase 2, not started)

Needs a Mux account in BAYSE's name, an access token and a signing key. Videos will play only with short-lived signed tokens issued to entitled members.

## Zoom (embedded live classes: built, waiting for the first live test)

Live classes open inside the Club with Zoom's Web Meeting SDK, for members and for the instructor (the instructor's room, below).

- **The room page (branded):** `/live/room/<class id>_<date>` is a BAYSE page: logo, class name, a clock ("Starts in 04:12", then "Time left 32:10") and a progress line. On a laptop or desktop (window 1024px or wider, with a mouse or trackpad) the video sits inside that page under the BAYSE bar, using Zoom's **Component View**, with a Leave button of ours. On phones and tablets Zoom only supports its full-window **Client View**, so there the BAYSE bar (logo, class, clock, Leave) stays fixed at the top and Zoom's view is moved down to start underneath it (the `#zmmtg-root` rules in `LiveRoom.tsx`). The rule is `wantsEmbeddedView` in `lib/live/room.ts`. Zoom's own chat is available in both views. **Not tested against a real meeting yet**: the video size (`stageSize`) on desktop and the phone layout under the bar both need checking in the first live test.
- **Before class (the lobby):** one header with the BAYSE logo, class name and countdown; "Your class starts in 04:12" (or "Your class is live" with a pulsing dot once it has started); the instructor's name and photo when they have a public profile; a "Get ready" row with icons (mat, water, grip socks); the camera and microphone rules; and one large **Enter class** button fixed at the bottom, with **Back to home** (the member's Today page) under it. After Enter class, a "Nearly mat time" screen ticks off five playful steps (finding your name on the list, rolling out your mat, filling your water bottle, dimming the lights, saving you a spot) with a light-hearted line under them that changes every few seconds. There are 40 lines for each class type and 40 general ones, in `lib/live/joining-lines.ts`. Colours for the whole room are charcoal, warm cream and a blush accent (`.live-room` in `app/globals.css`).
- **Going in:** a brief BAYSE screen covers the page while the video connects, then fades. On phones the video is revealed after 8 seconds at the latest, in case it is waiting on the member.
- **After class:** leaving, or the instructor ending the class, goes to `/live/room/<session>?done=1`: "Class complete", a 1 to 5 star rating (`live_class_ratings`, through `live_class_rate`) and the next live class with a link to book it.
- **BAYSE class chat** (`components/live/ClassChat.tsx`, `/api/live/chat`, table `live_class_messages`): replaces the video's own chat. Booked members can read and post from 15 minutes before the class until 15 minutes after it. The class's instructor, admins and virtual assistants post as BAYSE (highlighted) and can remove any message, from `/live/host/<session>` (linked from Teach → My classes and Admin → Classes). On a laptop the chat sits beside the video; on a phone it opens from the Chat button in the bar. **Needs the migration `20261203000200_live_class_chat.sql` applied to the live database.** Until then the room notices the chat is missing and leaves the video's own chat on, and ratings do not save.
- **Members are not told it is Zoom.** The word does not appear in anything members or visitors read: the site, the app, the room, error messages or the 1-to-1 checkout line. Keep it that way in new copy (say "live", "live video" or "the class"). Exceptions: the privacy policy still names Zoom as a provider, the back office and instructor portal use the name freely, and Zoom's own screen inside the room (its header, buttons and pop-ups) and the fallback and 1-to-1 links still open Zoom itself.
- **No People button:** members do not see the list of who else is in the class. Zoom has no setting for this, so `HIDE_PEOPLE_CSS` in `LiveRoom.tsx` hides its People button in both views. Not yet checked against a real meeting; re-check when the SDK version changes.
- **Microphones:** members should join muted and stay muted. That is set in Zoom, not here: each class meeting has **Mute participants upon entry** on, and the instructor switches off **Security → Allow participants to: Unmute themselves** once the class is open. Zoom then locks the microphone button for members on every device, including the Zoom app fallback.

- **Zoom app:** "The BAYSE Club" (development), installed on the BAYSE LIVE Zoom account, Meeting SDK switched on. While the app is unpublished it can only join meetings hosted by that account, which is where every class is hosted.
- **Credentials:** `ZOOM_SDK_CLIENT_ID` and `ZOOM_SDK_CLIENT_SECRET` in Netlify, scoped to production Functions. The secret only ever signs join tokens on the server. It is not in the repository, the browser bundle, any response or any log. Because of the scope, signing works on the live site only: not in local development, CI or previews (the route answers "unavailable" there).
- **Host credentials:** `ZOOM_S2S_ACCOUNT_ID`, `ZOOM_S2S_CLIENT_ID` and `ZOOM_S2S_CLIENT_SECRET` belong to the separate BAYSE LIVE Server-to-Server OAuth app with the `user:read:token:admin` scope. Set all three as secrets for production Functions. The function requests a five-minute Zoom Access Key (ZAK) for the account owner. Set `ZOOM_S2S_HOST_USER` to the Zoom user ID or email if the classes are hosted by another user on the account.
- **Member flow:** book a class on Live → from 15 minutes before, the booking shows **Join live class** → `/live/room/<class id>_<date>` (members only, outside the member layout because Zoom takes over the window) → the member taps Join → the browser asks `POST /api/live/join` → Zoom's SDK loads in the browser from `source.zoom.us` → the meeting opens. Leaving returns to `/live`.
- **Who gets a token:** `POST /api/live/join` with `{ "session": "<class id>_<date>" }`. It checks, in this order: signed in with a real account, device limit, health check, then `live_class_sdk_join` in the database: plan includes `live_classes` (or support staff, as for booking), an **active booking for that exact class and date**, the class is running and not cancelled, the room is open (15 minutes before until the end), and a Zoom meeting is set. Only then does it sign a Meeting SDK JWT with **role 0 (participant)**, valid for one hour. This route never signs the host role.
- **What comes back:** `signature`, `sdkKey` (the Client ID, public by design), `meetingNumber`, `passWord`, `userName` (first name). Nothing else. Responses are `no-store` for browsers and Netlify's CDN. Refusals carry a reason the room page turns into a clear message (`signed_out`, `not_entitled`, `not_booked`, `not_open`, `finished`, `not_running`, `no_meeting`, `unavailable`, …).
- **The instructor's room:** Instructor portal → My classes → **Open class room** → **Start class**. `POST /api/live/host` checks the instructor assignment or admin role and class window through `live_class_sdk_host`. After that check, it signs a meeting-specific host JWT (role 1) and requests a fresh ZAK so the instructor can open the room using their Club sign-in. The desktop and phone room both pass the ZAK to the Zoom SDK. The instructor can manage class chat and end the meeting from the room. Back-office links with `?chat=1` open class chat. If the room cannot connect, the instructor can use **Open the class in Zoom instead**.
- **Meeting details:** read from the class's saved Zoom link (Admin → Classes): the meeting number and the `pwd` passcode in the link. Members can no longer be sent the link by the embedded flow; they receive only the number and passcode once every check passes.
- **Fallback:** if Zoom's SDK cannot load or connect, the room page offers "Open in the Zoom app instead", which is the previous flow (`join_live_class`).
- **Booking is now required to join.** Before, tapping Join on an open class booked the member in. Now an open class the member has not booked shows **Book to join**; one tap books, the next joins.
- **SDK version:** `SDK_VERSION` in `components/live/LiveRoom.tsx` (6.10.0, UMD builds of both views from Zoom's CDN with its own React 18, kept separate from the app's React 19). Zoom retires old versions on a schedule: check the [changelog](https://developers.zoom.us/changelog/meeting-sdk/web/) each quarter.
- **Not set:** cross-origin isolation headers (SharedArrayBuffer). Zoom works without them; gallery view and virtual backgrounds are lighter. Adding them site-wide would affect Stripe and video embeds, so it needs its own test.

### Live test (after the migration and a production deploy)

1. Apply `supabase/migrations/20261203000100_embedded_live_join.sql` to the live database, then publish (push to `main`).
2. BAYSE LIVE schedules a test meeting; add it in Admin → Classes as a one-off class starting in a few minutes, with the meeting's invite link.
3. The assigned instructor opens the class room from their Club account and taps **Start class** in a browser signed out of Zoom. Confirm they see host controls. A test member on Inner Circle or Black books the class and taps **Join live class**. Check the instructor and member flows on a laptop and a phone.
4. Check the three refusals on the live site: signed out (401 `signed_out`), a member with no live classes (403 `not_entitled`), an entitled member with no booking (403 `not_booked`).

## Email (Resend connection built; member workflows still off)

- The server-only sender uses `RESEND_API_KEY` and sends through the Resend API. Set `RESEND_FROM_EMAIL` in Netlify to override the default `The BAYSE Club <hello@thebayseclub.com>` sender. Do not expose the API key with a `NEXT_PUBLIC_` prefix.
- Admin → Launch checklist has **Test Resend delivery**. It sends one test message only to the signed-in administrator's own email address. A successful response means Resend accepted the message; check the inbox and spam folder to confirm arrival.
- The test does not send anything to members and does not change `member_emails`. Keep that flag off until the member-facing templates and sending rules have been reviewed.
- Trial reminders, booking reminders and “class launched” notifications are not implemented yet. Sign-in, magic-link and password-reset emails continue to use Supabase Auth's email provider; configuring Resend SMTP there is a separate Supabase project setting.

## Studio booking system (Phase 6, not started)

The provider's API has not been checked yet. Until it is, studio managers verify links by hand in `/studio`.
## Member integration rollout

### Scan to log

The food diary accepts a barcode photo or a typed GTIN. The server requests product names and per-100g nutrition from Open Food Facts, and the member confirms a portion before saving to the existing diary. The request sends only the barcode to Open Food Facts. Test common UK products and both iOS and Android photo capture before launch. Add FatSecret only if the coverage results justify a second provider.

### Live replays

Enable Zoom cloud recording for classes approved for recording. Register `/api/zoom/recording` for `recording.completed` on the BAYSE LIVE Zoom account and set `ZOOM_RECORDING_WEBHOOK_SECRET` in Netlify. The event must match exactly one BAYSE timetable entry by its stored Zoom meeting number. A matching recording creates an on-demand draft. Admins review and upload the approved recording manually, or upload to Mux, create a **signed** playback ID and paste `https://player.mux.com/PLAYBACK_ID` into the draft. Configure the four Mux variables from `.env.example` for this option. Replays follow the existing on-demand access rules.

### Google Health

Enable Google Health API and register a web OAuth client with `https://www.thebayseclub.com/api/wearables/google/callback` as the redirect URI. Configure the Google Health variables in `.env.example` and complete the Google consent screen and any required verification. Start with approved test accounts. Tokens are encrypted in a browser cookie for up to 30 days. BAYSE requests a daily active-energy estimate from Google and Fitbit wearables and displays it separately from BAYSE class totals. A member can disconnect from the Wearables screen.

### Apple Health beta

On a Mac with Xcode and XcodeGen, run `xcodegen generate --spec ios/project.yml` from the repo root. Open `ios/BAYSEClub.xcodeproj`, choose the BAYSE development team, and run it on an iPhone with Pilates workouts in Apple Health. The beta reads the last 30 days with permission and keeps the results on the device. A TestFlight release and syncing data to the web account are pending.

### Member email

For a controlled test, set `BAYSE_MEMBER_EMAILS=true`, the Resend sender and API key, and a unique `BAYSE_MEMBER_EMAIL_JOB_SECRET` in the target runtime. The flag enables welcome emails on first onboarding completion and enables the authenticated email job. Netlify invokes the job every five minutes on the published site when the flag and secret are set. Use a dedicated test environment and recipient accounts before enabling in production. The job checks active bookings shortly before their class, and sends newly published replay links to booked members with access. Resend idempotency keys control duplicates. Member email copy is currently English.
