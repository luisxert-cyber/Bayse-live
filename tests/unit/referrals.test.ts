// Unit tests for Refer a friend. Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseCode, rewardBlocked, nextPaymentDate, freeWeekTarget, referralLink, FREE_WEEK_DAYS } from '../../lib/billing/referral-math';
import { mapSubscription } from '../../lib/billing/stripe-map';

const DAY = 86_400_000;
const now = Date.parse('2026-12-03T12:00:00Z');
const at = (days: number) => new Date(now + days * DAY).toISOString();
const sub = { status: 'active', trial_end: null, current_period_end: at(10), cancel_at_period_end: false, cancel_at: null };

test('referral codes are tidied and checked', () => {
  assert.equal(normaliseCode(' abcd2345 '), 'ABCD2345');
  assert.equal(normaliseCode('abc'), null);
  assert.equal(normaliseCode('ABCD-2345'), null);
  assert.equal(normaliseCode('../../admin'), null);
  assert.equal(normaliseCode(undefined), null);
  assert.equal(referralLink('https://www.thebayseclub.com/', 'ABCD2345'), 'https://www.thebayseclub.com/r/ABCD2345');
});

test('a free week needs a running membership that is not being cancelled', () => {
  assert.equal(rewardBlocked(sub), null);
  assert.equal(rewardBlocked({ ...sub, status: 'trialing', trial_end: at(3) }), null);
  assert.equal(rewardBlocked(null), 'no_membership');
  assert.equal(rewardBlocked({ ...sub, status: 'canceled' }), 'no_membership');
  assert.equal(rewardBlocked({ ...sub, status: 'past_due' }), 'payment_overdue');
  assert.equal(rewardBlocked({ ...sub, cancel_at_period_end: true }), 'cancelling');
  assert.equal(rewardBlocked({ ...sub, cancel_at: at(30) }), 'cancelling');
});

test('the next payment is the trial end on a trial, the period end otherwise', () => {
  assert.equal(nextPaymentDate(sub), at(10));
  assert.equal(nextPaymentDate({ status: 'trialing', trial_end: at(3), current_period_end: at(3) }), at(3));
  assert.equal(nextPaymentDate({ status: 'active', trial_end: at(-20), current_period_end: at(8) }), at(8));
});

test('one friend moves the next payment back exactly 7 days', () => {
  assert.equal(FREE_WEEK_DAYS, 7);
  assert.deepEqual(freeWeekTarget(at(10), null, now), { target: at(17), alreadyApplied: false });
});

test('friends stack: each one adds another week on top of the last', () => {
  const first = freeWeekTarget(at(10), null, now).target;
  const second = freeWeekTarget(first, null, now).target;
  const third = freeWeekTarget(second, null, now).target;
  assert.equal(third, at(31));
});

test('a retry never adds a second week for the same friend', () => {
  // Stripe already moved the payment to the saved date: nothing more to do.
  assert.deepEqual(freeWeekTarget(at(17), at(17), now), { target: at(17), alreadyApplied: true });
  // Saved, but Stripe was not told before the earlier try stopped: finish the move to the same date.
  assert.deepEqual(freeWeekTarget(at(10), at(17), now), { target: at(17), alreadyApplied: false });
});

test('a saved date that time has overtaken is worked out again from the real next payment', () => {
  // The earlier try was weeks ago; the membership has renewed since and the next payment is later than the saved date.
  assert.deepEqual(freeWeekTarget(at(20), at(-5), now), { target: at(27), alreadyApplied: false });
  assert.deepEqual(freeWeekTarget(at(20), at(12), now), { target: at(27), alreadyApplied: false });
});

test('a payment date that has just passed counts from now, never from the past', () => {
  assert.equal(freeWeekTarget(at(-1), null, now).target, at(7));
});

test('a paying member in a free week is saved as active with the moved payment date', () => {
  const end = Math.floor((now + 17 * DAY) / 1000);
  const row = mapSubscription({
    id: 'sub_1', status: 'trialing', customer: 'cus_1', trial_end: end,
    metadata: { bayse_free_week_member: '1' },
    items: { data: [{ price: { id: 'price_1' }, current_period_end: end }] },
  });
  assert.equal(row.status, 'active');
  assert.equal(row.free_week_member, true);
  assert.equal(row.current_period_end, new Date(end * 1000).toISOString());
  // A new member whose first trial was made longer is still on a free trial.
  const trial = mapSubscription({ id: 'sub_2', status: 'trialing', customer: 'cus_2', trial_end: end });
  assert.equal(trial.status, 'trialing');
  assert.equal(trial.free_week_member, false);
  // Once the free week is over Stripe says active again, and it stays active.
  assert.equal(mapSubscription({ id: 'sub_1', status: 'active', customer: 'cus_1', metadata: { bayse_free_week_member: '1' } }).status, 'active');
});
