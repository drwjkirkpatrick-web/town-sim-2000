import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { projectBudget, setTaxRate, setFunding } from '../src/core/budget.js';

function fresh() { return createCityState({ name: 'Budgetburg', seed: 2000 }); }

test('tax rate setter clamps to 0–20 and changes projected revenue', () => {
  const s = fresh();
  s.stats.population = 1000; s.stats.jobsC = 200; s.stats.jobsI = 200;
  const before = projectBudget(s).revenue.propertyTax;
  assert.equal(setTaxRate(s, 'R', 99), 20);
  assert.equal(s.taxRates.R, 20);
  assert.ok(projectBudget(s).revenue.propertyTax > before);
  assert.equal(setTaxRate(s, 'C', -5), 0);
  assert.equal(s.taxRates.C, 0);
  assert.equal(setTaxRate(s, 'Z', 10), null);
  assert.equal(setTaxRate(s, 'I', 7.6), 8);
});

test('funding setter snaps to 5% and clamps to 0–100', () => {
  const s = fresh();
  assert.equal(setFunding(s, 'police', 33), 35);
  assert.equal(s.funding.police, 35);
  assert.equal(setFunding(s, 'fire', 999), 100);
  assert.equal(setFunding(s, 'education', -5), 0);
  assert.equal(setFunding(s, 'parks', 50), null);
  assert.deepEqual(Object.keys(s.funding).sort(), ['education', 'fire', 'health', 'police', 'transit']);
});
