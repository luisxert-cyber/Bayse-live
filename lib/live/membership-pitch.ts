// What someone who books single live classes is shown about BAYSE Inner Circle: what a single class leaves
// out, and how the two prices compare. Pure (no React, no database), so it is unit-tested and the sums can
// never drift from the prices: change a price and every sentence here follows.
import { STANDARD_PENCE, gbp } from '../billing/offer-math';
import { LIVE_CLASSES_PLANNED, ON_DEMAND_CLASSES } from '../site/offer';
import { DROP_IN_PENCE } from './drop-in';
import { tx } from '../i18n/translate';

const CLUB_28 = STANDARD_PENCE.club['28_days'];

/** How many single classes can be bought for no more than 28 days of Inner Circle. */
export const SINGLES_FOR_ONE_MEMBERSHIP = Math.floor(CLUB_28 / DROP_IN_PENCE);
/** Three live classes a week for 28 days. */
const REGULAR_CLASSES = 12;

export const PITCH = {
  /** "4 single classes come to £39.96. Inner Circle is £39.99 every 28 days, with unlimited live classes." */
  maths: `${SINGLES_FOR_ONE_MEMBERSHIP} single classes come to ${gbp(SINGLES_FOR_ONE_MEMBERSHIP * DROP_IN_PENCE)}. Inner Circle is ${gbp(CLUB_28)} every 28 days, with unlimited live classes.`,
  /** "Take three live classes a week and each one works out at £3.33." */
  perClass: `Take three live classes a week and each one works out at ${gbp(Math.round(CLUB_28 / REGULAR_CLASSES))}.`,
  benefits: [
    `Unlimited live classes: up to ${LIVE_CLASSES_PLANNED} a week`,
    `${ON_DEMAND_CLASSES} on-demand Pilates classes, any time`,
    'Your personal plan and six programmes for your stage of life',
    'Nutrition, daily progress scores and the weekly league',
    'The workout builder and The BAYSE Club community',
  ],
  singleOnly: 'A single class is one place in one class. None of this is included.',
} as const;

/** The heading: before the class it is about value, afterwards about how the class went. */
export const pitchTitle = (when: 'before' | 'after') => (when === 'after' ? tx('Enjoyed your class? Make it unlimited') : tx('Coming to more than one? Make it unlimited'));
