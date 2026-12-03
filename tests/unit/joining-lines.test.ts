import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERAL_LINES, JOINING_LINES, joiningLines, lineAt, LINE_MS } from '../../lib/live/joining-lines';

// The class types the back office offers (live_classes.class_type).
const TYPES = ['Pilates', 'Strength', 'Mobility', 'Beginner', '50+', 'Prenatal', 'Postnatal'];

test('joining lines: 40 short, different lines for every class type and 40 general ones', () => {
  assert.deepEqual(Object.keys(JOINING_LINES).sort(), [...TYPES].sort());
  const seen = new Set<string>();
  for (const set of [GENERAL_LINES, ...TYPES.map((t) => JOINING_LINES[t])]) {
    assert.equal(set.length, 40);
    for (const line of set) {
      assert.ok(line.length > 0 && line.length <= 52, line);
      assert.ok(!seen.has(line), `repeated: ${line}`);
      seen.add(line);
    }
  }
});

test('joining lines: a class uses its own type, and the general set without one', () => {
  assert.equal(joiningLines('Prenatal'), JOINING_LINES.Prenatal);
  assert.equal(joiningLines(null), GENERAL_LINES);
  assert.equal(joiningLines('Something new'), GENERAL_LINES);
  assert.equal(lineAt(GENERAL_LINES, 0), GENERAL_LINES[0]);
  assert.equal(lineAt(GENERAL_LINES, LINE_MS), GENERAL_LINES[1]);
  assert.equal(lineAt(GENERAL_LINES, LINE_MS * 40), GENERAL_LINES[0]);
});
