// Unit tests for the membership offer (two memberships, annual billing, BAYSE Black retired) and the single
// live class. Pure logic only. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STANDARD_PENCE, SELLABLE_PLAN_KEYS, RETIRED_PLAN_KEYS, ANNUAL_OFFER, ANNUAL_SAVING_NOTE, INTERVAL_LABEL,
  annualSaving, billedText, gbp, intervalsOffered, isSellablePlan, monthlyEquivalent, parseInterval, parsePlanChoice,
  pickPrice, planCta, planChoiceValue, savingInMonths, stripePriceMismatch, yearAt28DayRate,
} from '../../lib/billing/offer-math';
import { TIERS, FAQS, SINGLE_CLASS_LINK, SINGLE_CLASS_PRICE, LIVE_CLASSES_UNLIMITED } from '../../lib/site/offer';
import { cancelPlan } from '../../lib/billing/cancel';
import { nextPaymentFromPreview, nextPaymentFromRecord } from '../../lib/billing/next-payment';
import { mapSubscription, HANDLED_EVENTS } from '../../lib/billing/stripe-map';
import { trialDaysFor } from '../../lib/billing/trial-math';
import { checkoutRule, pricesFor } from '../../lib/billing/studio-pricing';
import { freeWeekTarget } from '../../lib/billing/referral-math';
import { PITCH, SINGLES_FOR_ONE_MEMBERSHIP, pitchTitle } from '../../lib/live/membership-pitch';
import { DROP_IN_LABEL, DROP_IN_PENCE, DROP_IN_CURRENCY, checkoutOutcome, innerCircleUpsell, paymentIntentId, bookPath, publicBookPath } from '../../lib/live/drop-in';
import { parseSessionId, sessionId } from '../../lib/live/session';

test('the two online memberships and their prices', () => {
  assert.deepEqual([...SELLABLE_PLAN_KEYS], ['essential', 'club']);
  assert.deepEqual(TIERS.map((t) => t.name), ['BAYSE Foundation', 'BAYSE Inner Circle']);
  assert.equal(TIERS[0].price, '£19.99');
  assert.equal(TIERS[0].annual, '£169');
  assert.equal(TIERS[1].price, '£39.99');
  assert.equal(TIERS[1].annual, '£339');
});

test('annual: 13 payments over 52 weeks, the saving and the calendar-month equivalent', () => {
  const f = STANDARD_PENCE.essential, ic = STANDARD_PENCE.club;
  assert.equal(gbp(yearAt28DayRate(f['28_days'])), '£259.87');
  assert.equal(gbp(yearAt28DayRate(ic['28_days'])), '£519.87');
  assert.equal(gbp(annualSaving(f['28_days'], f.year)), '£90.87');
  assert.equal(gbp(annualSaving(ic['28_days'], ic.year)), '£180.87');
  assert.equal(gbp(monthlyEquivalent(f.year)), '£14.08');
  assert.equal(gbp(monthlyEquivalent(ic.year)), '£28.25');
  // "about 4.2 months' worth of membership"
  assert.equal(savingInMonths(f['28_days'], f.year), 4.2);
  assert.equal(savingInMonths(ic['28_days'], ic.year), 4.2);
  assert.equal(TIERS[0].annualSaving, '£90.87');
  assert.equal(TIERS[1].annualMonthly, '£28.25');
  assert.equal(annualSaving(1000, 20000), 0, 'a saving is never negative');
});

test('the prices on the website are the prices the database migration creates', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261204000100_annual_billing_black_retired.sql', import.meta.url), 'utf8');
  assert.match(sql, new RegExp(`\\('essential', ${STANDARD_PENCE.essential.year}\\)`));
  assert.match(sql, new RegExp(`\\('club', ${STANDARD_PENCE.club.year}\\)`));
  const seed = readFileSync(new URL('../../supabase/seed.sql', import.meta.url), 'utf8');
  assert.match(seed, new RegExp(`\\('essential',${STANDARD_PENCE.essential.year}\\),\\('club',${STANDARD_PENCE.club.year}\\)`));
  // BAYSE Black: not sold, but its plan and prices are kept (never deleted) so existing subscriptions are still recognised.
  assert.match(sql, /update public\.plans set sellable = false where key = 'coaching'/);
  assert.doesNotMatch(sql, /delete from public\.(plans|prices)/);
});

test('billing switch wording', () => {
  assert.equal(INTERVAL_LABEL['28_days'], 'Every 28 days');
  assert.equal(INTERVAL_LABEL.year, 'Annual');
  assert.equal(ANNUAL_OFFER, 'Pay annually and get 4 months on us');
  assert.equal(ANNUAL_SAVING_NOTE, 'Saving compared with 13 payments at the every-28-days rate over 52 weeks.');
  assert.equal(billedText('year'), 'billed yearly');
  assert.equal(billedText('28_days'), 'billed every 28 days');
});

test('plan card: the full price and interval beside the button, by trial eligibility', () => {
  assert.deepEqual(planCta('BAYSE Inner Circle', 33900, 'year', 7), { button: 'Start 7 days free', line: '7 days free, then £339 billed yearly' });
  assert.deepEqual(planCta('BAYSE Inner Circle', 33900, 'year', 0), { button: 'Join Inner Circle', line: '£339 due today, then billed yearly' });
  assert.deepEqual(planCta('BAYSE Inner Circle', 3999, '28_days', 7), { button: 'Start 7 days free', line: '7 days free, then £39.99 billed every 28 days' });
  assert.deepEqual(planCta('BAYSE Foundation', 16900, 'year', 7), { button: 'Start 7 days free', line: '7 days free, then £169 billed yearly' });
  assert.deepEqual(planCta('BAYSE Foundation', 1999, '28_days', 0), { button: 'Join Foundation', line: '£19.99 due today, then billed every 28 days' });
});

test('BAYSE Black is not for sale: by plan key or by the database flag', () => {
  assert.deepEqual([...RETIRED_PLAN_KEYS], ['coaching']);
  assert.equal(isSellablePlan('coaching', true), false, 'the key alone retires it, even if the flag were switched back on');
  assert.equal(isSellablePlan('club', false), false, 'the database flag alone stops sales');
  assert.equal(isSellablePlan('club', true), true);
  assert.equal(isSellablePlan('essential'), true);
  assert.equal(isSellablePlan(null), false);
  assert.equal(isSellablePlan('something_new', true), false);
  // No Black anywhere in what is offered, and no bundled 1-to-1 in a membership.
  assert.ok(!TIERS.some((t) => (t.key as string) === 'coaching' || /black/i.test(t.name)));
  assert.ok(!TIERS.some((t) => (t.items as readonly string[]).some((i) => /1-to-1|private/i.test(i))));
  assert.ok(!FAQS.some((f) => /Black/.test(f.a) || /Black/.test(f.q)));
});

test('the plan and interval chosen on the pricing page survive sign-up, and only real choices are accepted', () => {
  assert.equal(planChoiceValue({ plan: 'club', interval: 'year' }), 'club.year');
  assert.deepEqual(parsePlanChoice('club.year'), { plan: 'club', interval: 'year' });
  assert.deepEqual(parsePlanChoice('essential', '28_days'), { plan: 'essential', interval: '28_days' });
  assert.deepEqual(parsePlanChoice('club', 'annual'), { plan: 'club', interval: 'year' });
  assert.equal(parsePlanChoice('coaching.year'), null, 'Black cannot be chosen');
  assert.equal(parsePlanChoice('coaching', '28_days'), null);
  assert.equal(parsePlanChoice('club.month'), null);
  assert.equal(parsePlanChoice(undefined), null);
  assert.equal(parsePlanChoice('club'), null);
  assert.equal(parseInterval('year'), 'year');
  assert.equal(parseInterval('28_days'), '28_days');
  assert.equal(parseInterval('weekly'), null);
});

test('annual respects studio eligibility: studio members are never shown or sold the standard annual prices', () => {
  const prices = [
    { id: 'f28', plan_id: 'essential', billing_interval: '28_days', audience: 'standard' as const },
    { id: 'fy', plan_id: 'essential', billing_interval: 'year', audience: 'standard' as const },
    { id: 'ic28', plan_id: 'club', billing_interval: '28_days', audience: 'standard' as const },
    { id: 'icy', plan_id: 'club', billing_interval: 'year', audience: 'standard' as const },
    { id: 'ics', plan_id: 'club', billing_interval: '28_days', audience: 'studio' as const },
  ];
  const online = pricesFor(prices, false), studio = pricesFor(prices, true);
  assert.deepEqual(intervalsOffered(online), ['28_days', 'year'], 'every 28 days first: it is the default');
  assert.deepEqual(intervalsOffered(studio), ['28_days'], 'no annual switch for studio members');
  assert.equal(pickPrice(online, 'club', 'year')?.id, 'icy');
  assert.equal(pickPrice(online, 'essential', '28_days')?.id, 'f28');
  assert.equal(pickPrice(studio, 'club', 'year'), null);
  // The server refuses the standard annual price for a verified studio member, and the studio price for anyone else.
  assert.equal(checkoutRule('club', 'standard', true), 'use_studio_price');
  assert.equal(checkoutRule('club', 'studio', false), 'not_eligible');
  assert.equal(checkoutRule('club', 'standard', false), 'ok');
});

test('one free trial per account across both tiers and both intervals', () => {
  assert.equal(trialDaysFor(false, 7), 7);
  assert.equal(trialDaysFor(true, 7), 0, 'a second plan, on either interval, starts without a trial');
});

test('a Stripe price is only accepted if it charges what our price says', () => {
  const annual = { amount_pence: 33900, currency: 'gbp', billing_interval: 'year' };
  const every28 = { amount_pence: 3999, currency: 'gbp', billing_interval: '28_days' };
  assert.equal(stripePriceMismatch(annual, { unit_amount: 33900, currency: 'gbp', active: true, recurring: { interval: 'year', interval_count: 1 } }), null);
  assert.equal(stripePriceMismatch(every28, { unit_amount: 3999, currency: 'gbp', active: true, recurring: { interval: 'week', interval_count: 4 } }), null);
  assert.equal(stripePriceMismatch(every28, { unit_amount: 3999, currency: 'GBP', recurring: { interval: 'day', interval_count: 28 } }), null);
  assert.ok(stripePriceMismatch(annual, { unit_amount: 3999, currency: 'gbp', recurring: { interval: 'year', interval_count: 1 } }), 'wrong amount');
  assert.ok(stripePriceMismatch(annual, { unit_amount: 33900, currency: 'gbp', recurring: { interval: 'week', interval_count: 4 } }), 'a 28-day price on the annual row');
  assert.ok(stripePriceMismatch(every28, { unit_amount: 3999, currency: 'gbp', recurring: { interval: 'month', interval_count: 1 } }), 'monthly is not every 28 days');
  assert.ok(stripePriceMismatch(annual, { unit_amount: 33900, currency: 'usd', recurring: { interval: 'year', interval_count: 1 } }), 'wrong currency');
  assert.ok(stripePriceMismatch(annual, { unit_amount: 33900, currency: 'gbp', recurring: null }), 'a one-off price');
  assert.ok(stripePriceMismatch(annual, { unit_amount: 33900, currency: 'gbp', active: false, recurring: { interval: 'year', interval_count: 1 } }), 'archived');
});

test('cancelling an annual membership ends with the paid year and never charges another', () => {
  const now = new Date('2027-01-10T10:00:00Z');
  // Renewal is only 10 days away: a 28-day membership would owe one final payment, an annual one does not.
  const annual = cancelPlan('active', '2027-01-20T10:00:00Z', null, now, 'year');
  assert.deepEqual(annual, { endsAt: '2027-01-20T10:00:00.000Z', finalPayment: false, finalPaymentOn: null, trial: false });
  const every28 = cancelPlan('active', '2027-01-20T10:00:00Z', null, now, '28_days');
  assert.equal(every28.finalPayment, true);
  assert.equal(cancelPlan('active', '2027-01-20T10:00:00Z', null, now).finalPayment, true, 'every 28 days is the default');
  // On an annual free trial: ends with the trial, nothing charged.
  assert.deepEqual(cancelPlan('trialing', '2027-01-17T10:00:00Z', '2027-01-17T10:00:00Z', now, 'year'), { endsAt: '2027-01-17T10:00:00Z', finalPayment: false, finalPaymentOn: null, trial: true });
});

test('account billing: the next amount and date', () => {
  const price = { amount_pence: 33900, currency: 'gbp' };
  const base = { status: 'active', trial_end: null, current_period_end: '2027-12-03T09:00:00.000Z', cancel_at_period_end: false, cancel_at: null };
  assert.deepEqual(nextPaymentFromRecord(base, price), { amountPence: 33900, currency: 'gbp', at: '2027-12-03T09:00:00.000Z', source: 'record' });
  // On trial: the first payment is at the end of the trial.
  assert.equal(nextPaymentFromRecord({ ...base, status: 'trialing', trial_end: '2026-12-10T09:00:00.000Z' }, price)?.at, '2026-12-10T09:00:00.000Z');
  // Cancelled to end with the period: nothing more is taken.
  assert.equal(nextPaymentFromRecord({ ...base, cancel_at_period_end: true }, price), null);
  assert.equal(nextPaymentFromRecord({ ...base, cancel_at: '2027-12-03T09:00:00.000Z' }, price), null);
  // 28 days' notice with one final payment: that payment still shows.
  assert.equal(nextPaymentFromRecord({ ...base, current_period_end: '2027-01-20T09:00:00.000Z', cancel_at: '2027-02-17T09:00:00.000Z' }, { amount_pence: 3999, currency: 'gbp' })?.amountPence, 3999);
  assert.equal(nextPaymentFromRecord({ ...base, status: 'canceled' }, price), null);
  // A legacy price we cannot read still gives the date.
  assert.equal(nextPaymentFromRecord(base, null)?.amountPence, null);
  // Stripe's preview of the next invoice wins when it can be read (codes and credits included).
  assert.deepEqual(nextPaymentFromPreview({ amount_due: 30510, currency: 'GBP', next_payment_attempt: 1828522800 }), { amountPence: 30510, currency: 'gbp', at: new Date(1828522800 * 1000).toISOString(), source: 'stripe' });
  assert.equal(nextPaymentFromPreview(null), null);
});

test('Refer a friend on an annual membership: the next payment moves a week and billing shows the moved date', () => {
  const next = '2027-12-03T09:00:00.000Z';
  const { target } = freeWeekTarget(next, null, new Date('2026-12-20T09:00:00Z').getTime());
  assert.equal(target, '2027-12-10T09:00:00.000Z');
  // Stripe reports the free week as a trial; a paying annual member stays "active" with the moved date.
  const row = mapSubscription({ id: 'sub_1', status: 'trialing', customer: 'cus_1', trial_end: Date.parse(target) / 1000, current_period_end: Date.parse(next) / 1000, metadata: { bayse_free_week_member: '1' }, items: { data: [{ price: { id: 'price_annual' } }] } });
  assert.equal(row.status, 'active');
  assert.equal(row.current_period_end, target);
  assert.equal(row.stripe_price_id, 'price_annual');
});

test('single live class: price, label and links', () => {
  assert.equal(DROP_IN_PENCE, 999);
  assert.equal(DROP_IN_CURRENCY, 'gbp');
  assert.equal(gbp(DROP_IN_PENCE), '£9.99');
  assert.equal(SINGLE_CLASS_PRICE, '£9.99');
  assert.equal(DROP_IN_LABEL, 'Book this live class · £9.99');
  assert.equal(SINGLE_CLASS_LINK, 'Book a single live class · £9.99');
  const id = sessionId('0b9c1c1e-1111-4222-8333-444455556666', '2026-12-08');
  assert.equal(bookPath(id), `/live/book/${id}`);
  assert.equal(publicBookPath(id), `/book/${id}`);
  assert.deepEqual(parseSessionId(id), { classId: '0b9c1c1e-1111-4222-8333-444455556666', date: '2026-12-08' });
});

test('single live class: only a paid checkout books the place', () => {
  const base = { id: 'cs_1', mode: 'payment', metadata: { live_class_purchase_id: 'p1' }, payment_intent: 'pi_1' };
  assert.equal(checkoutOutcome({ ...base, status: 'complete', payment_status: 'paid' }), 'fulfil');
  assert.equal(checkoutOutcome({ ...base, status: 'complete', payment_status: 'unpaid' }), 'wait', 'a payment still settling shows "confirming"');
  assert.equal(checkoutOutcome({ ...base, status: 'complete', payment_status: 'no_payment_required' }), 'wait', 'a single class is never free');
  assert.equal(checkoutOutcome({ ...base, status: 'expired', payment_status: 'unpaid' }), 'close');
  assert.equal(checkoutOutcome({ ...base, status: 'open', payment_status: 'unpaid' }), 'ignore');
  // Not a single class: memberships and 1-to-1s are left to their own handlers.
  assert.equal(checkoutOutcome({ id: 'cs_2', mode: 'subscription', status: 'complete', payment_status: 'paid', metadata: { live_class_purchase_id: 'p1' } }), 'ignore');
  assert.equal(checkoutOutcome({ id: 'cs_3', mode: 'payment', status: 'complete', payment_status: 'paid', metadata: { private_session_id: 'x' } }), 'ignore');
  assert.equal(paymentIntentId(base), 'pi_1');
  assert.equal(paymentIntentId({ ...base, payment_intent: { id: 'pi_2' } }), 'pi_2');
  for (const e of ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired', 'charge.refunded']) {
    assert.ok(HANDLED_EVENTS.has(e), `${e} is handled`);
  }
});

test('after a single class: the right Inner Circle offer for the buyer', () => {
  const fresh = innerCircleUpsell({ subscribed: false, hadMembership: false, hasLiveAccess: false });
  assert.equal(`${fresh?.text} ${fresh?.cta}`, 'Enjoyed your class? Try Inner Circle free for 7 days');
  assert.equal(fresh?.href, '/join?plan=club&billing=28_days', 'straight into the Inner Circle signup');
  const used = innerCircleUpsell({ subscribed: false, hadMembership: true, hasLiveAccess: false });
  assert.equal(used?.cta, 'Explore Inner Circle', 'no second free trial is promised');
  assert.equal(innerCircleUpsell({ subscribed: true, hadMembership: true, hasLiveAccess: true }), null, 'members are not sold to');
  assert.equal(innerCircleUpsell({ subscribed: false, hadMembership: false, hasLiveAccess: true }), null);
  // The link names a plan that is on sale.
  assert.deepEqual(parsePlanChoice('club', '28_days'), { plan: 'club', interval: '28_days' });
});

test('single class buyers: the Inner Circle comparison follows the prices', () => {
  // 4 x £9.99 = £39.96, a penny under 28 days of Inner Circle (£39.99); a fifth class costs more than the membership.
  assert.equal(SINGLES_FOR_ONE_MEMBERSHIP, 4);
  assert.ok(SINGLES_FOR_ONE_MEMBERSHIP * DROP_IN_PENCE <= STANDARD_PENCE.club['28_days']);
  assert.ok((SINGLES_FOR_ONE_MEMBERSHIP + 1) * DROP_IN_PENCE > STANDARD_PENCE.club['28_days']);
  assert.equal(PITCH.maths, '4 single classes come to £39.96. Inner Circle is £39.99 every 28 days, with unlimited live classes.');
  assert.equal(PITCH.perClass, 'Take three live classes a week and each one works out at £3.33.');
  assert.ok(PITCH.benefits[0].startsWith('Unlimited live classes'));
  assert.equal(pitchTitle('after'), 'Enjoyed your class? Make it unlimited');
  // The website says the same thing about live classes on Inner Circle.
  assert.ok(TIERS[1].items.some((i) => i === LIVE_CLASSES_UNLIMITED && i.startsWith('Unlimited live classes')));
});
