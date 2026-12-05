import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCircles } from '../../lib/community/discovery';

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
