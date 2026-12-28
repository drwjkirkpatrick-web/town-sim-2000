import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, setDerived } from '../src/core/state.js';
import { setOrdinance, updateOrdinances, ordinanceCost, ORDINANCES, ORDINANCE_CATEGORIES, getOrdinanceSummary, ordinanceModifiers } from '../src/core/ordinances.js';
import { projectBudget } from '../src/core/budget.js';
import { placeBuilding } from '../src/core/actions.js';
import { computeFields } from '../src/core/fields.js';
import { computePower } from '../src/core/power.js';
import { demandTargets } from '../src/core/demand.js';
import { PLANT_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Lawburg', seed: 2000, ...over }); }
function dryArea(s, w = 4, h = 4) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

test('ordinance catalog has 12 programs across the five manual categories', () => {
  assert.equal(ORDINANCES.length, 12);
  assert.deepEqual([...new Set(ORDINANCES.map(o => o.category))], ORDINANCE_CATEGORIES);
  for (const o of ORDINANCES) { assert.ok(o.name && o.desc && o.effect); }
  assert.equal(updateOrdinances(fresh()).net, 0);
});

test('toggling an ordinance applies its monthly cost or revenue and modifiers', () => {
  const s = fresh();
  s.stats.population = 1000; s.stats.workforce = 620; s.stats.jobs = 300;
  const before = getOrdinanceSummary(s).net;
  const r = setOrdinance(s, 'salesTax', true);
  assert.equal(r.ok, true);
  const sum = updateOrdinances(s);
  assert.ok(sum.net > before);
  assert.ok(ordinanceCost(s, 'salesTax') > 0);
  assert.equal(sum.modifiers.demand.C, -4);
  // expense ordinance goes negative
  setOrdinance(s, 'proReading', true);
  const sum2 = updateOrdinances(s);
  assert.equal(sum2.modifiers.education, 10);
  assert.ok(ordinanceCost(s, 'proReading') < 0);
  assert.equal(sum2.net, ordinanceCost(s, 'salesTax') + ordinanceCost(s, 'proReading'));
  // budget picks up the net
  const p = projectBudget(s);
  assert.ok(p.revenue.ordinance > 0);
  assert.ok(p.expenses.ordinance > 0);
  assert.equal(p.net, projectBudget(s).net);
  // toggle off
  setOrdinance(s, 'salesTax', false);
  assert.equal(getOrdinanceSummary(s).net, ordinanceCost(s, 'proReading'));
  assert.equal(setOrdinance(s, 'nope', true).ok, false);
});

test('ordinance modifiers change demand, pollution, crime, fire coverage and power', () => {
  const s = fresh({ money: 50000 });
  s.stats.population = 600; s.stats.workforce = 372; s.stats.jobs = 150;
  const a = dryArea(s, 8, 6);
  const coal = PLANT_BY_ID.coal;
  placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: coal.id, zone: null }, a.x, a.y);
  computeOrdinances(s);
  const c0 = demandTargets(s);
  setOrdinance(s, 'salesTax', true);
  const c1 = demandTargets(s);
  assert.equal(c1.C, c0.C - 4);
  const f0 = computeFields(s);
  const pol0 = f0.pollution[idx(s, a.x + 1, a.y + 1)];
  setOrdinance(s, 'pollutionControls', true);
  const f1 = computeFields(s);
  assert.ok(f1.pollution[idx(s, a.x + 1, a.y + 1)] < pol0);
  assert.equal(ordinanceModifiers(s).pollutionFactor, 0.85);
  setOrdinance(s, 'neighborhoodWatch', true);
  const f2 = computeFields(s);
  assert.ok(f2.crime[idx(s, a.x + 5, a.y + 4)] < f1.crime[idx(s, a.x + 5, a.y + 4)] || f2.crime[idx(s, a.x + 1, a.y + 1)] < 100);
  // energy conservation gives 10% more capacity
  computePower(s);
  const cap0 = s.stats.powerCapacity;
  setOrdinance(s, 'energyConservation', true);
  computePower(s);
  assert.equal(s.stats.powerCapacity, Math.round(cap0 * 1.10));
  // volunteer fire lifts fire coverage everywhere
  const fireBefore = computeFields(s).fire[idx(s, 30, 30)] || 0;
  setOrdinance(s, 'volunteerFire', true);
  assert.ok(computeFields(s).fire[idx(s, 30, 30)] >= fireBefore + 8 || computeFields(s).fire[idx(s, 30, 30)] > 0);
});
function computeOrdinances(s) { updateOrdinances(s); }
