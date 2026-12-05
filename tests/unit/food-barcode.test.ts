import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foodBarcode, packagedFood } from '../../lib/nourish/barcode';

test('product lookup accepts a valid GTIN and checks the final digit', () => {
  assert.equal(foodBarcode(' 5012345678900 '), '5012345678900');
  assert.equal(foodBarcode('5012345678901'), null);
  assert.equal(foodBarcode('50123456789x0'), null);
});

test('product lookup preserves zero and leaves absent or implausible nutrition blank', () => {
  assert.deepEqual(packagedFood({
    product_name: ' Example yoghurt ',
    nutriments: { 'energy-kcal_100g': 48, proteins_100g: 0, fat_100g: 101 },
  }), { name: 'Example yoghurt', per100g: { calories: 48, protein_g: 0, carbs_g: null, fat_g: null } });
  assert.equal(packagedFood({ nutriments: {} }), null);
});
