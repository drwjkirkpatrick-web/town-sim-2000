import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, tileAt, idx } from '../src/core/state.js';
import { setZone, placeBuilding } from '../src/core/actions.js';
import { updateDemand, demandTargets, vacantZoned, demandLabel } from '../src/core/demand.js';
import { ZONE } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Demandton', seed: 2000, ...over }); }
function zonePatch(s, zone, count, dense = false) {
  let n = 0;
  for (let y = 4; y < s.size - 2 && n < count; y++) for (let x = 4; x < s.size - 2 && n < count; x++) {
    const i = idx(s, x, y);
    if (s.terrain.water[i] || s.terrain.beach[i] || tileAt(s, x, y).zone) continue;
    if (setZone(s, x, y, zone, dense).ok) n++;
  }
  return n;
}
function settle(s, n = 20) { for (let i = 0; i < n; i++) updateDemand(s); return s.demand; }

test('new cities begin with positive demand in all three sectors', () => {
  const s = fresh();
  const t = demandTargets(s);
  assert.ok(t.R > 0 && t.C > 0 && t.I > 0, JSON.stringify(t));
  const d = settle(s);
  assert.ok(d.R > 0 && d.C > 0 && d.I > 0);
  assert.ok(d.R <= 100 && d.C <= 100 && d.I <= 100);
  assert.ok(s.demand === d && typeof d.R === 'number');
});

test('over-taxing one sector lowers its demand without crashing the others', () => {
  const base = settle(fresh());
  const taxed = fresh();
  taxed.taxRates.R = 20;
  const d = settle(taxed);
  assert.ok(d.R < base.R - 10, `R ${d.R} vs ${base.R}`);
  assert.ok(Math.abs(d.C - base.C) < 6);
  assert.ok(Math.abs(d.I - base.I) < 6);
});

test('vacant zoned supply pulls demand down (oversupply)', () => {
  const s = fresh();
  zonePatch(s, ZONE.R, 60, true);
  assert.ok(vacantZoned(s).R >= 50);
  const d = settle(s);
  assert.ok(d.R < 15, `R demand ${d.R}`);
  assert.ok(d.R < settle(fresh()).R - 12);
});

test('population and jobs shift commercial and industrial demand', () => {
  const s = fresh();
  s.stats.population = 1200;
  s.stats.workforce = 740;
  s.stats.jobs = 500;
  const t = demandTargets(s);
  assert.ok(t.C > demandTargets(fresh()).C + 10);
  assert.ok(t.I > demandTargets(fresh()).I); // labour surplus wants industry
  // If jobs exceed workforce, industrial demand cools and residential demand warms.
  const s2 = fresh();
  s2.stats.population = 200; s2.stats.workforce = 120; s2.stats.jobs = 500;
  const t2 = demandTargets(s2);
  assert.ok(t2.R > demandTargets(fresh()).R + 5);
  assert.ok(t2.I < t.I - 15);
});

test('demand changes are smoothed and clamped', () => {
  const s = fresh();
  s.taxRates.R = 20;
  const before = s.demand.R;
  updateDemand(s, { rate: 0.35 });
  assert.ok(s.demand.R < before);
  assert.ok(s.demand.R > -100);
  s.demand.R = 99;
  s.taxRates.R = 0;
  for (let i = 0; i < 50; i++) updateDemand(s, { rate: 1 });
  assert.ok(s.demand.R <= 100);
  assert.equal(demandLabel(60), 'sizzling');
  assert.equal(demandLabel(-30), 'oversupplied');
});
