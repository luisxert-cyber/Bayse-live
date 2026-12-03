// The wording on a plan's button and the price line beside it, in the visitor's language.
// Pure (no React, no database) so it is unit-tested. In English it is word for word what planCta() in
// offer-math.ts gives; a unit test holds the two together. The translator is called `tr` here because the
// screens that use this already call the plan `t`.
import type { Translate } from '../i18n/translate';
import { gbp, type BillingInterval } from './offer-math';

export function planCtaText(tr: Translate, planName: string, amountPence: number, interval: BillingInterval, trialDays: number, format: (minor: number) => string = gbp): { button: string; line: string } {
  const price = format(amountPence), yearly = interval === 'year';
  if (trialDays > 0) return {
    button: tr('Start {n} days free', { n: trialDays }),
    line: yearly ? tr('{n} days free, then {price} billed yearly', { n: trialDays, price }) : tr('{n} days free, then {price} billed every 28 days', { n: trialDays, price }),
  };
  return {
    button: tr('Join {plan}', { plan: planName.replace(/^BAYSE /, '') }),
    line: yearly ? tr('{price} due today, then billed yearly', { price }) : tr('{price} due today, then billed every 28 days', { price }),
  };
}
