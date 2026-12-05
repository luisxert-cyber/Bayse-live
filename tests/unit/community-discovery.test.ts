import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCircles } from '../../lib/community/discovery';
import { circleQuery, clubKind, communityHref } from '../../lib/community/navigation';

const circles = [
  { name: 'Evening group', description: 'Gentle movement', member_count: 12, max_members: 12 },
  { name: 'Café crew', description: 'Evening stretch', member_count: 3, max_members: 12 },
  { name: 'Morning group', description: null, member_count: 0, max_members: 12 },
];

test('Circle discovery searches names and descriptions regardless of accents or case', () => {
  assert.deepEqual(findCircles(circles, 'CAFE  stretch'), [circles[1]]);
  assert.deepEqual(findCircles(circles, 'missing'), []);
});

test('Circle discovery puts available places first and preserves the original listing order within each group', () => {
  assert.deepEqual(findCircles(circles, ''), [circles[1], circles[2], circles[0]]);
  assert.deepEqual(findCircles(circles, 'evening'), [circles[1], circles[0]]);
  assert.equal(circles[0].name, 'Evening group');
});

test('Community detail and feedback links carry the selected search or filter', () => {
  const detail = communityHref('/community/circles/fixture', { q: circleQuery('  Café crew  ') }, 'circle-feed');
  assert.equal(detail, '/community/circles/fixture?q=Caf%C3%A9+crew#circle-feed');
  assert.equal(communityHref(detail, { e: 'Try again' }), '/community/circles/fixture?q=Caf%C3%A9+crew&e=Try+again#circle-feed');
  assert.equal(communityHref('/community/clubs/fixture?kind=walk&e=old', { ok: 'reported' }), '/community/clubs/fixture?kind=walk&ok=reported');
  assert.equal(communityHref('/community/clubs', { kind: clubKind('toString') }), '/community/clubs');
  assert.equal(communityHref('/you'), '/community');
});
