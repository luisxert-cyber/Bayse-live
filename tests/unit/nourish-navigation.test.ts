import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nourishRedirect, recipeOrigin, recipeReturn } from '../../lib/nourish/navigation';

test('recipes return to the plan, saved list, or selected filter they were opened from', () => {
  assert.equal(recipeReturn(recipeOrigin('plan')), '/nourish?tab=plan');
  assert.equal(recipeReturn(recipeOrigin('saved')), '/nourish?tab=saved');
  assert.equal(recipeReturn(recipeOrigin('quick')), '/nourish?tag=quick');
  assert.equal(recipeReturn(recipeOrigin('toString')), '/nourish');
  assert.equal(recipeReturn(recipeOrigin('https://example.com')), '/nourish');
});

test('filter and day survive a failed action, and success replaces stale feedback', () => {
  assert.equal(nourishRedirect('/nourish?tab=diary&d=2026-12-03', 'error'), '/nourish?tab=diary&d=2026-12-03&e=1');
  assert.equal(nourishRedirect('/nourish/recipe?from=plan&e=1', 'ingredients'), '/nourish/recipe?from=plan&ok=ingredients');
  assert.equal(nourishRedirect('/nourish?tab=diary&d=2026-12-04#today', 'logged'), '/nourish?tab=diary&d=2026-12-04&ok=logged#today');
  assert.equal(nourishRedirect('/nourish?tab=list&ok=ingredients&e=1'), '/nourish?tab=list');
});

test('only Nourish routes accept a return from a form', () => {
  assert.equal(nourishRedirect('/nourish/../../you', 'error'), '/nourish?e=1');
  assert.equal(nourishRedirect('https://example.com/nourish', 'error'), '/nourish?e=1');
  assert.equal(nourishRedirect('/nourishing', 'error'), '/nourish?e=1');
});
