import { test } from 'node:test';
import assert from 'node:assert/strict';
import { londonWallClockIso, renderMemberEmail } from '../../lib/email/templates';

test('member email templates render safe, useful welcome copy', () => {
  const email = renderMemberEmail('welcome', { firstName: '<Luis>' }, 'https://club.example');
  assert.equal(email.subject, 'Welcome to The BAYSE Club');
  assert.match(email.text, /Welcome, <Luis>/);
  assert.match(email.html, /&lt;Luis&gt;/);
  assert.doesNotMatch(email.html, /<h1[^>]*>Welcome, <Luis>/);
  assert.match(email.html, /https:\/\/club\.example\/today/);
});

test('booking emails include the class, UK time and booking link', () => {
  const email = renderMemberEmail('live_booking', {
    className: 'Evening Flow',
    startsAt: '2026-07-01T18:00:00.000Z',
    minutes: 40,
  });
  assert.equal(email.subject, 'Booked: Evening Flow');
  assert.match(email.text, /Evening Flow/);
  assert.match(email.text, /Wednesday 1 July at 19:00/);
  assert.match(email.text, /https:\/\/www\.thebayseclub\.com\/live#bookings/);
});

test('membership and payment templates have actionable subjects and links', () => {
  const started = renderMemberEmail('membership_started', {
    planName: 'Inner Circle',
    trialEnd: '2026-12-11T00:00:00.000Z',
    currentPeriodEnd: '2027-01-08T00:00:00.000Z',
  });
  assert.equal(started.subject, 'Your BAYSE membership is ready');
  assert.match(started.text, /Inner Circle/);
  assert.match(started.text, /11 December 2026/);

  const failed = renderMemberEmail('payment_failed');
  assert.equal(failed.subject, 'Action needed: update your BAYSE payment');
  assert.match(failed.text, /https:\/\/www\.thebayseclub\.com\/you\/membership/);
});

test('UK timetable wall-clock values account for GMT and BST', () => {
  assert.equal(londonWallClockIso('2026-01-01', '19:00:00'), '2026-01-01T19:00:00.000Z');
  assert.equal(londonWallClockIso('2026-07-01', '19:00:00'), '2026-07-01T18:00:00.000Z');
});
