// What The BAYSE Club offers, in one place, so the website, pricing page and FAQs say the same thing.
// Update here when the offer changes.
import { STANDARD_PENCE, annualSaving, gbp, monthlyEquivalent, yearAt28DayRate } from '../billing/offer-math';
import { DROP_IN_PENCE } from '../live/drop-in';
import { tx } from '../i18n/translate';

const P = STANDARD_PENCE;
const saving = (k: 'essential' | 'club') => gbp(annualSaving(P[k]['28_days'], P[k].year));

// Live timetable (master brief, 19 Nov 2026): 17 classes live now, 10 more coming soon (27 a week), all 40 minutes, UK time.
// The timetable itself lives in the database (public.live_classes); these counts are for website copy.
// Review attendance after 4 to 6 weeks before adding more slots.
export const LIVE_CLASS_MINUTES = 40;
export const LIVE_CLASSES_PLANNED = 27;
// Inner Circle members can book every live class on the timetable: there is no cap on how many (owner brief, 3 Dec 2026).
export const LIVE_CLASSES_UNLIMITED = `Unlimited live classes: up to ${LIVE_CLASSES_PLANNED} a week with BAYSE instructors`;
export const LIVE_CLASS_STRUCTURE = tx('5-minute warm-up, 30-minute main class, 5-minute cool-down');

// Fallback only: the live count shown to visitors comes from the database timetable, so launching a class updates it.
export const LIVE_CLASSES_PER_WEEK = 17;

export const ON_DEMAND = [
  { name: 'Mat Pilates', note: tx('The BAYSE method, on the mat') },
  { name: 'Full Body Sculpt', note: tx('Pilates with light weights') },
  { name: 'Strength', note: tx('Build strong, capable muscles') },
  { name: 'Core and Abs', note: tx('Deep core, every level') },
  { name: 'Glutes and Lower Body', note: tx('Shape and stability') },
  { name: 'Mobility and Stretch', note: tx('Move and feel better') },
  { name: 'Express', note: tx('10 to 15 minutes, any day') },
  { name: 'Beginner Pilates', note: tx('Start from the very first breath') },
];

export const PROGRAMMES = [
  { name: 'Pilates Foundations', weeks: tx('4, 6 or 8 weeks'), for: tx('New to Pilates? Learn breath, alignment and control.'), level: tx('Beginner'),
    sessions: [['Breath & Alignment', 15], ['Mat Fundamentals', 25], ['Core Ignition', 15], ['Gentle Full Body', 25], ['Sunrise Stretch', 10]] },
  { name: 'Strong & Sculpt', weeks: tx('4 to 12 weeks'), for: tx('Pilates and strength for tone and full-body strength.'), level: tx('Intermediate'),
    sessions: [['Full Body Sculpt', 30], ['Glute Burn', 25], ['Long Lean Arms', 20], ['Signature Sculpt', 45], ['Core Burner', 15]] },
  { name: 'Core & Posture', weeks: tx('4, 6 or 8 weeks'), for: tx('A stronger centre and a taller, easier posture.'), level: tx('All levels'),
    sessions: [['Deep Core', 20], ['Desk Release', 12], ['Spine Mobility', 15], ['Core & Glutes', 25]] },
  { name: 'Mobility & Restore', weeks: tx('4, 6 or 8 weeks'), for: tx('Ease stiffness and recover well.'), level: tx('All levels'),
    sessions: [['Slow Flow', 30], ['Hip Opener', 15], ['Stretch & Restore', 20], ['Wind-down', 10]] },
  { name: 'Healthy Habits', weeks: tx('6 to 12 weeks'), for: tx('Movement, simple nutrition and habits that last.'), level: tx('All levels'),
    sessions: [['Express Full Body', 15], ['Walk & Talk', 30], ['Core Burner', 15], ['Slow Flow', 30]] },
  { name: 'Move More', weeks: tx('4, 6 or 8 weeks'), for: tx('Gentle movement and walking, no equipment.'), level: tx('Beginner'),
    sessions: [['Wake-up Flow', 10], ['Gentle Full Body', 25], ['Walk & Talk', 30], ['Wind-down', 10]] },
] as const;

// A taste of the on-demand library planned for launch (mat-based, no reformer needed).
// Shown as a preview on the website: classes are not playable until the library opens.
export type LibraryClass = { id: number; name: string; minutes: number; focus: 'Full body' | 'Core' | 'Glutes & legs' | 'Upper body' | 'Stretch'; level: 1 | 2 | 3; kit: 'Mat' | 'Mat + weights' | 'Mat + band' };
export const LIBRARY: LibraryClass[] = [
  { id: 1, name: 'Mat Fundamentals', minutes: 25, focus: 'Full body', level: 1, kit: 'Mat' },
  { id: 2, name: 'Signature Sculpt', minutes: 45, focus: 'Full body', level: 2, kit: 'Mat + weights' },
  { id: 3, name: 'Core Burner', minutes: 15, focus: 'Core', level: 2, kit: 'Mat' },
  { id: 4, name: 'Glute Burn', minutes: 25, focus: 'Glutes & legs', level: 2, kit: 'Mat + band' },
  { id: 5, name: 'Sunrise Stretch', minutes: 10, focus: 'Stretch', level: 1, kit: 'Mat' },
  { id: 6, name: 'Long Lean Arms', minutes: 20, focus: 'Upper body', level: 2, kit: 'Mat + weights' },
  { id: 7, name: 'Deep Core', minutes: 20, focus: 'Core', level: 1, kit: 'Mat' },
  { id: 8, name: 'Advanced Flow', minutes: 45, focus: 'Full body', level: 3, kit: 'Mat' },
  { id: 9, name: 'Desk Release', minutes: 12, focus: 'Stretch', level: 1, kit: 'Mat' },
  { id: 10, name: 'Standing Legs', minutes: 30, focus: 'Glutes & legs', level: 2, kit: 'Mat + weights' },
  { id: 11, name: 'Teaser Series', minutes: 15, focus: 'Core', level: 3, kit: 'Mat' },
  { id: 12, name: 'Slow Flow', minutes: 30, focus: 'Stretch', level: 1, kit: 'Mat' },
];

export const CLUBS = [
  { name: 'Padel Club', body: tx('Members set up games, choose a level and fill the court. The app keeps track of places and the waiting list.') },
  { name: 'Walk Club', body: tx('Weekly walks from public meeting points near you, with distance and pace shown up front.') },
  { name: 'Social Club', body: tx('Coffee, brunch and evenings out, arranged by members for members.') },
  { name: 'BAYSE Circles', body: tx('Small groups of 10 to 20 who train at similar times and want to keep each other going.') },
];

export const FAQS = [
  { q: 'What do I need at home?', a: 'A mat and a little floor space. Some sessions use light weights or a resistance band, and every one shows you what to use instead if you do not have them. No reformer needed, but if you have one at home there are reformer classes too.' },
  { q: 'I am a complete beginner. Is it for me?', a: 'Yes. Tell us that when you build your plan and we will start you on Pilates Foundations, with beginner options in every live class.' },
  { q: 'Do I have to turn my camera on in live classes?', a: 'No, it is up to you. With your camera on, your instructor can watch your form and give you pointers.' },
  { q: 'I have a BAYSE code. How do I use it?', a: 'Choose a plan, then tap "Add promotion code" on the payment page and enter your code. A free-membership code means you are not charged. Codes cannot be added to studio member prices.' },
  { q: 'Can I cancel?', a: 'Yes, from your account. Cancel during your 7-day free trial and you will not be charged. After that, a membership paid every 28 days needs 28 days’ notice: if your next payment falls inside the notice you pay one last period and keep everything until it ends. An annual membership runs to the end of the year you have paid for and does not renew.' },
  { q: 'Can I pay once a year?', a: `Yes. Foundation is ${gbp(P.essential.year)} a year and Inner Circle is ${gbp(P.club.year)} a year, each paid in one go. Against 13 payments at the every-28-days rate that saves ${saving('essential')} and ${saving('club')}.` },
  { q: 'I am a BAYSE studio member. What do I get?', a: 'Active £99 and £148 studio memberships include BAYSE Foundation at no extra cost, and half price on Inner Circle (£19.99 every 28 days). Link your studio membership in the app and your studio confirms it.' },
  { q: 'I am pregnant, postnatal or have an injury.', a: 'Please check with your doctor or physio first. Tell your instructor before class and they will give you options. Remote classes cannot replace an in-person assessment.' },
  { q: 'Is my information private?', a: 'Yes. Anything about your health stays private to you, and other members only see your chosen display name.' },
];

// One line used across the website.
export const STRAPLINE = tx('More than Pilates. Your community, your movement, your BAYSE.');

// Online membership (brief 3 Dec 2026): two memberships, BAYSE Foundation and BAYSE Inner Circle, each paid
// every 28 days or once a year. BAYSE Black is no longer sold; members already on it keep it.
// Foundation is the workout builder and the community. Everything else is Inner Circle. Verified £99 and £148
// studio members get Foundation free and half price on Inner Circle (studioPrice, every 28 days only).
// The amounts charged live in the database (public.prices) and Stripe; lib/billing/offer-math.ts holds the public
// prices shown here and a unit test checks they match the database migration.
export const STUDIO_NOTE = 'Studio member prices are for active £99 and £148 BAYSE studio memberships, checked by your studio before they apply.';
export const BILLING = 'every 28 days';
// Company details used in the legal pages (Companies House, checked 19 Nov 2026).
export const COMPANY = { name: 'Northwest Reformer Pilates Ltd', number: '16010894', office: '312 Ripponden Road, Oldham, OL4 2NY, England' };
// The mailbox members are told to write to. It must exist and be read before launch.
export const SUPPORT_EMAIL = 'support@thebayseclub.com';
export const LEGAL_UPDATED = '19 November 2026';
// Library size shown on the website (owner instruction, 19 Nov 2026). These are the numbers for launch:
// the classes and moves are being filmed and were not all in the app when this was written.
// Check both against the real library before the site opens to the public (docs/deployment.md).
export const ON_DEMAND_CLASSES = '250+';
export const BUILDER_MOVES = '200+';
export const PRIVATE_SESSION_PRICE = '£44.99';
export const TIERS = [
  {
    key: 'essential', name: 'BAYSE Foundation', price: gbp(P.essential['28_days']), annual: gbp(P.essential.year), annualSaving: saving('essential'),
    annualMonthly: gbp(monthlyEquivalent(P.essential.year)), yearAt28: gbp(yearAt28DayRate(P.essential['28_days'])),
    studioPrice: 'Free', tagline: 'Builder and community',
    bestFor: 'Build Pilates sessions around your time and equipment, and join The BAYSE Club community.',
    items: [`Workout builder: a class made for your time and kit in seconds, from ${BUILDER_MOVES} moves`, 'The BAYSE Club community: the feed, General Chat, Circles and Clubs'],
    not: [],
    highlight: '', studioHighlight: 'Included with your studio membership',
  },
  {
    key: 'club', name: 'BAYSE Inner Circle', price: gbp(P.club['28_days']), annual: gbp(P.club.year), annualSaving: saving('club'),
    annualMonthly: gbp(monthlyEquivalent(P.club.year)), yearAt28: gbp(yearAt28DayRate(P.club['28_days'])),
    studioPrice: '£19.99', tagline: 'Most popular', featured: true,
    bestFor: 'Unlimited live classes, on-demand Pilates and a personal plan that fits your week.',
    items: ['Everything in Foundation', `${ON_DEMAND_CLASSES} on-demand Pilates classes for beginner, intermediate and advanced`, 'Reformer at home classes, if you have a bed', LIVE_CLASSES_UNLIMITED, 'Your personal plan, built from your answers', 'Six programmes for your stage of life, from Begin to Midlife', 'Nutrition: recipes with videos, a weekly food plan and a food diary', 'Daily recovery, sleep and effort scores, no watch needed', 'Levels, the weekly league, challenges and member rewards'],
    not: [],
    highlight: 'The full BAYSE Club for £1.43 a day', studioHighlight: 'The full BAYSE Club for 71p a day',
  },
] as const;
export type Tier = (typeof TIERS)[number];
// A single online live class, paid once at booking (lib/live/drop-in.ts holds the amount charged).
export const SINGLE_CLASS_PRICE = gbp(DROP_IN_PENCE);
export const SINGLE_CLASS_LINK = `Book a single live class · ${SINGLE_CLASS_PRICE}`;

// Parts of BAYSE that open in stages after launch. The website labels them honestly.
export const OPENING_IN_STAGES = tx('Opening in stages');
