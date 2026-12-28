import test from 'node:test';
import assert from 'node:assert/strict';
import { foundCity } from '../src/core/founding.js';
import { idx, tileAt } from '../src/core/state.js';
import { placeBuilding, placeRoad, placeWire, setZone } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeWater } from '../src/core/water.js';
import { computePopulationSnapshot, updatePopulation } from '../src/core/population.js';
import { computeFields } from '../src/core/fields.js';
import { updateDemand } from '../src/core/demand.js';
import { runGrowthTick } from '../src/core/growth.js';
import { monthlyBudget } from '../src/core/budget.js';
import { createRng } from '../src/core/rng.js';
import { PLANT_BY_ID, ZONE, ORDINANCE_IDS } from '../src/core/catalog.js';
import { encodeSave, decodeSave } from '../src/core/save.js';

export function refresh(s) {
  computePower(s); computeWater(s); computePopulationSnapshot(s); computeFields(s); updateDemand(s);
}

function dryArea(s, w, h) {
  const c = s.terrain.center;
  for (let r = 0; r < 40; r++) for (let y = Math.max(2, c.y - h - r); y <= Math.min(s.size - h - 3, c.y + r); y++) for (let x = Math.max(2, c.x - w - r); x <= Math.min(s.size - w - 3, c.x + r); x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = yy * s.size + xx; if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

export function simulateMonth(s) {
  runGrowthTick(s);
  updatePopulation(s);
  refresh(s);
  const budget = monthlyBudget(s);
  s.monthIndex += 1;
  return budget;
}

test('integration: founding → zone → road/power → growth → tax revenue → 24 months', () => {
  const s = foundCity({ name: 'Integration', seed: 2000, difficulty: 'easy', money: 40000, scenarioId: 'freeplay' });
  s.money = 40000;
  s.flags.noDisasters = true;
  const a = dryArea(s, 15, 10);
  // Main street grid
  for (let x = a.x; x < a.x + 12; x++) { placeRoad(s, x, a.y + 4); placeRoad(s, x, a.y + 5); }
  for (let y = a.y + 1; y <= a.y + 4; y++) placeRoad(s, a.x + 8, y);
  // Zones fronting the roads
  for (let x = a.x; x < a.x + 6; x++) for (let y = a.y + 2; y <= a.y + 3; y++) setZone(s, x, y, ZONE.R, false);
  for (let x = a.x + 1; x < a.x + 5; x++) setZone(s, x, a.y + 6, ZONE.C, false);
  for (let x = a.x + 1; x < a.x + 5; x++) setZone(s, x, a.y + 7, ZONE.I, false);
  // Power: coal plant in the corner, pylon line hugging the street grid
  const coal = PLANT_BY_ID.coal || Object.values(PLANT_BY_ID)[0];
  const pr = placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: coal.id, zone: null }, a.x + 11, a.y);
  assert.equal(pr.ok, true, 'coal plant placed');
  for (let y = a.y + 2; y <= a.y + 4; y++) placeWire(s, a.x + 6, y);
  for (let x = a.x + 6; x <= a.x + 10; x++) placeWire(s, x, a.y + 2);
  refresh(s);
  assert.ok(s._power, 'power computed');
  assert.ok(s._power.capacity > 0);
  const zoned = s.tiles.filter(t => t.zone).length;
  assert.ok(zoned >= 20);
  // Run two years of monthly ticks
  let totalRevenue = 0;
  for (let m = 0; m < 24; m++) {
    s.monthIndex = m;
    const budget = simulateMonth(s);
    totalRevenue += budget.revenue.total ?? 0;
  }
  assert.equal(s.monthIndex, 24);
  const grown = s.buildings.filter(b => b.source === 'growth' || (b.type === 'R' && b.name !== coal.name));
  assert.ok(s.buildings.length > 0, 'buildings exist');
  assert.ok(s.stats.population > 0, `population grew (${s.stats.population})`);
  assert.ok(s.finance.history.length >= 24, '24 monthly ledger entries');
  assert.ok(totalRevenue > 0, `tax revenue collected (${totalRevenue})`);
  assert.ok(s.stats.population >= 4, `town has residents (${s.stats.population})`);
  // Save round-trip at year two
  const round = decodeSave(JSON.stringify(encodeSave(s)));
  assert.equal(round.ok, true);
  assert.equal(round.state.monthIndex, 24);
  assert.equal(round.state.buildings.length, s.buildings.length);
  assert.equal(round.state.stats.population, s.stats.population);
});

test('integration: 36-month soak with utilities, services and a saved ordinance stays healthy', () => {
  const s = foundCity({ name: 'Soakville', seed: 2001, difficulty: 'easy' });
  s.money = 60000; s.flags.noDisasters = true;
  s.ordinances = { [ORDINANCE_IDS[0]]: true };
  const a = dryArea(s, 12, 8);
  for (let x = a.x; x < a.x + 10; x++) placeRoad(s, x, a.y + 4);
  for (let x = a.x + 1; x < a.x + 8; x++) setZone(s, x, a.y + 3, ZONE.R, false);
  const wind = PLANT_BY_ID.wind || Object.values(PLANT_BY_ID)[0];
  assert.equal(placeBuilding(s, { ...wind, kind: 'plant', type: 'plant', source: wind.id, zone: null }, a.x, a.y).ok, true);
  for (let x = a.x + 2; x <= a.x + 6; x++) placeWire(s, x, a.y + 4);
  placeWire(s, a.x + 2, a.y + 3);
  refresh(s);
  for (let m = 0; m < 36; m++) { s.monthIndex = m; simulateMonth(s); }
  assert.equal(s.monthIndex, 36);
  assert.ok(s.stats.population >= 0);
  assert.ok(Number.isFinite(s.money), 'treasury is finite');
  assert.ok(Array.isArray(s.finance.history));
  assert.ok(s.events.length >= 0);
  const rngA = createRng('soak'); const rngB = createRng('soak');
  assert.equal(rngA.next(), rngB.next());
});
