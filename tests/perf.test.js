import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx } from '../src/core/state.js';
import { placeBuilding, placeWire } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeWater } from '../src/core/water.js';
import { computeFields } from '../src/core/fields.js';
import { computePopulationSnapshot } from '../src/core/population.js';
import { updateDemand } from '../src/core/demand.js';
import { monthlyBudget } from '../src/core/budget.js';
import fs from 'node:fs';

test('1,000-building soak stays within budget and keeps state sane', () => {
  const s = createCityState({ name: 'Soakton', seed: 2000, money: 200000 });
  // 2,000 residents' worth of houses placed directly along a grid
  let created = 0;
  for (let y = 2; y < 27 && created < 1000; y++) for (let x = 2; x < 42 && created < 1000; x++) {
    const id = s.nextBuildingId++;
    const b = { id, kind: 'R', type: 'R', name: 'Soak House', x, y, w: 1, h: 1, level: 1, variant: created % 8, residents: 6, jobs: 0, popCapacity: 6, jobCapacity: 0, capacity: 0, builtMonth: 0, construction: 0, abandoned: false, powered: true, watered: true, hasRoad: true, railServed: false, source: 'growth', output: 0, upkeep: 0, radius: 0, serviceZone: null, pollution: 0 };
    s.tiles[idx(s, x, y)].building = id; s.tiles[idx(s, x, y)].zone = 1; s.buildings.push(b); created++;
  }
  const t0 = performance.now();
  computePower(s); computeWater(s); computePopulationSnapshot(s); computeFields(s); updateDemand(s); monthlyBudget(s);
  const elapsed = performance.now() - t0;
  assert.equal(s.buildings.length, 1000);
  assert.equal(s.stats.population, 6000);
  assert.ok(s.stats.jobs >= 0);
  assert.ok(elapsed < 800, `soak took ${elapsed.toFixed(1)} ms`);
  assert.equal(s.finance.history.length, 1);
  assert.ok(s.money > 0);
  // Renderer stats contract exists even without a DOM (shape check).
  const rendererSrc = fs.readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  assert.match(rendererSrc, /this\.perf = \{ frames: 0/);
  assert.match(rendererSrc, /items\.length/);
});
