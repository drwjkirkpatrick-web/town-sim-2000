import test from 'node:test';
import assert from 'node:assert/strict';
import { foundCity } from '../src/core/founding.js';
import { placeBuilding, placeRoad, placeWire, setZone } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeWater } from '../src/core/water.js';
import { computePopulationSnapshot, updatePopulation } from '../src/core/population.js';
import { computeFields } from '../src/core/fields.js';
import { updateDemand } from '../src/core/demand.js';
import { runGrowthTick } from '../src/core/growth.js';
import { monthlyBudget } from '../src/core/budget.js';
import { PLANT_BY_ID, ZONE } from '../src/core/catalog.js';
import { updateOrdinances } from '../src/core/ordinances.js';

function refresh(s) { updateOrdinances(s); computePower(s); computeWater(s); computePopulationSnapshot(s); computeFields(s); updateDemand(s); }

export function buildStarter(tax = 7, { removePlant = false } = {}) {
  const s = foundCity({ name: 'Balance', seed: 2000, difficulty: 'easy', money: 50000, scenarioId: 'freeplay' });
  s.money = 50000; s.flags.noDisasters = true; s.taxRates = { R: tax, C: tax, I: tax };
  const c = s.terrain.center; let a = null;
  for (let r = 0; r < 30 && !a; r++) for (let y = Math.max(2, c.y - 8 - r); y <= Math.min(s.size - 12, c.y + r) && !a; y++) for (let x = Math.max(2, c.x - 12 - r); x <= Math.min(s.size - 18, c.x + r); x++) {
    let ok = true;
    for (let yy = y; yy < y + 12 && ok; yy++) for (let xx = x; xx < x + 15; xx++) { const i = yy * s.size + xx; if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) { a = { x, y }; break; }
  }
  for (let x = a.x; x <= a.x + 11; x++) { placeWire(s, x, a.y); placeWire(s, x, a.y + 4); placeWire(s, x, a.y + 8); }
  for (let x = a.x; x <= a.x + 10; x++) { placeRoad(s, x, a.y + 2); placeRoad(s, x, a.y + 6); placeRoad(s, x, a.y + 10); }
  for (const y of [a.y + 1, a.y + 3, a.y + 5]) for (let x = a.x; x <= a.x + 9; x++) setZone(s, x, y, ZONE.R, false);
  for (let x = a.x; x <= a.x + 4; x++) { setZone(s, x, a.y + 7, ZONE.C, false); setZone(s, x, a.y + 9, ZONE.I, false); }
  for (let y = a.y; y <= a.y + 8; y++) placeWire(s, a.x + 11, y);
  for (let y = a.y + 1; y <= a.y + 10; y++) placeRoad(s, a.x + 10, y);
  const coal = PLANT_BY_ID.coal;
  const pr = placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: 'coal', zone: null }, a.x + 12, a.y);
  if (removePlant) { s.buildings = s.buildings.filter(b => b.id !== pr.building.id); s.tiles[a.y * s.size + a.x + 12].building = null; s.tiles[(a.y + 1) * s.size + a.x + 12].building = null; s.tiles[(a.y + 2) * s.size + a.x + 12].building = null; }
  refresh(s);
  return s;
}

export function simulate(s, months) {
  let rev = 0;
  for (let m = 0; m < months; m++) {
    runGrowthTick(s); updatePopulation(s); refresh(s);
    const b = monthlyBudget(s); rev += b.revenue?.total || 0; s.monthIndex++;
  }
  refresh(s);
  return { pop: s.stats.population, buildings: s.buildings.length, money: Math.round(s.money), revenue: Math.round(rev), powerPct: s._power.pct };
}

test('10-year well-managed starter grows steadily and stays solvent', () => {
  const s = buildStarter(7);
  const y1 = simulate(s, 12);
  const y5 = simulate(s, 48);
  const y10 = simulate(s, 60);
  console.log('BALANCE 10y', { y1, y5, y10, powerPct: s._power.pct, approval: s.stats.approval, unemployment: s.stats.unemployment });
  assert.ok(y10.pop > y1.pop, `population should grow (${y1.pop} → ${y10.pop})`);
  assert.ok(y10.pop >= 100, `10-year town pop ${y10.pop}`);
  assert.ok(y10.money > 0, `solvent at year 10 (${y10.money})`);
  assert.ok(y10.revenue > 0, 'tax revenue collected');
  assert.ok(y10.buildings >= 10, `buildings ${y10.buildings}`);
});

test('neglect — 20% tax and no power — stalls or shrinks the town', () => {
  const s = buildStarter(20, { removePlant: true });
  const y1 = simulate(s, 12);
  const y5 = simulate(s, 48);
  const y10 = simulate(s, 60);
  console.log('BALANCE neglect', { y1, y5, y10 });
  const healthy = (() => { const h = buildStarter(7); simulate(h, 12); return simulate(h, 108); })();
  assert.ok(y10.pop < healthy.pop, `neglected town (${y10.pop}) should trail healthy (${healthy.pop})`);
  assert.ok(y10.buildings <= 1 || y10.pop < 50, `neglect should stall growth (${y10.pop} pop, ${y10.buildings} buildings)`);
});
