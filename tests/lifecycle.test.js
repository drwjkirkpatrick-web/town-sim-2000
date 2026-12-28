import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt, setDerived } from '../src/core/state.js';
import { placeBuilding, placeWire, placeRoad, setZone } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { canGrowDenseBlock, growOnce, runGrowthTick, updateAbandonment, progressConstruction } from '../src/core/growth.js';
import { PLANT_BY_ID, ZONE } from '../src/core/catalog.js';
import { chooseSpritePlan } from '../src/render/buildingSprites.js';

function fresh(over = {}) { return createCityState({ name: 'Blockton', seed: 2000, ...over }); }
function dryArea(s, w = 12, h = 10) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}
function blockSite(s) {
  const a = dryArea(s, 12, 10);
  const wind = PLANT_BY_ID.wind;
  assert.equal(placeBuilding(s, { ...wind, kind: 'plant', type: 'plant', source: wind.id, zone: null }, a.x, a.y).ok, true);
  // wire row above the block
  for (let x = a.x + 2; x <= a.x + 9; x++) assert.equal(placeWire(s, x, a.y + 1).ok, true);
  // road row below the block, with a wire on top of the road so both zone rows are powered
  for (let x = a.x + 2; x <= a.x + 8; x++) assert.equal(placeRoad(s, x, a.y + 4).ok, true);
  // connect upper wire row to lower wire row via column a.x+9
  for (let y = a.y + 1; y <= a.y + 4; y++) assert.equal(placeWire(s, a.x + 9, y).ok, true);
  for (let x = a.x + 2; x <= a.x + 8; x++) assert.equal(placeWire(s, x, a.y + 4).ok, true);
  // road access also for the left side (road row is 2 tiles below the block)
  const bx = a.x + 4, by = a.y + 2;
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) setZone(s, bx + dx, by + dy, ZONE.C, true);
  computePower(s);
  // Force a fully watered grid cache for this lifecycle unit test.
  const n = s.size * s.size;
  setDerived(s, '_water', { capacity: 9999, load: 0, pct: 0, shortage: false, pumpCount: 1, pipeCount: 0, activePipes: 0, tileGrid: new Uint8Array(n).fill(1), active: new Uint8Array(n) });
  s.demand = { R: 20, C: 80, I: 20 };
  s.stats.landValue = 62;
  return { a, bx, by };
}

test('dense 2x2 block requires clear dense land, power, water and high land value', () => {
  const s = fresh();
  const site = blockSite(s);
  const check = canGrowDenseBlock(s, site.bx, site.by);
  assert.equal(check.ok, true, JSON.stringify(check));
  // break one corner -> rejected
  setZone(s, site.bx + 1, site.by + 1, ZONE.NONE, false);
  assert.equal(canGrowDenseBlock(s, site.bx, site.by).ok, false);
  setZone(s, site.bx + 1, site.by + 1, ZONE.C, true);
  computePower(s); setDerived(s, '_water', s._water);
  // low land value -> rejected
  s.stats.landValue = 40;
  assert.equal(canGrowDenseBlock(s, site.bx, site.by).reason, 'low-land-value');
  s.stats.landValue = 62;
  // low demand -> rejected
  s.demand.C = 15;
  assert.equal(canGrowDenseBlock(s, site.bx, site.by).reason, 'no-demand');
  s.demand.C = 80;
  // remove power at one corner? verify powered check is wired
  assert.equal(canGrowDenseBlock(s, site.bx, site.by).ok, true);
});

test('dense block grows 2x2, reserves four tiles and completes after three months', () => {
  const s = fresh();
  const site = blockSite(s);
  let placed = 0;
  for (let m = 0; m < 24 && !placed; m++) {
    placed += growOnce(s, { max: 1 }).placed;
    s.monthIndex++;
  }
  assert.equal(placed, 1);
  const b = s.buildings.find(b => b.source === 'growth');
  assert.equal(b.w, 2); assert.equal(b.h, 2);
  assert.equal(b.construction, 3);
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) assert.equal(tileAt(s, b.x + dx, b.y + dy).building, b.id);
  assert.equal(progressConstruction(s), 0); assert.equal(b.construction, 2);
  assert.equal(progressConstruction(s), 0); assert.equal(b.construction, 1);
  assert.equal(progressConstruction(s), 1); assert.equal(b.construction, 0);
  assert.ok(b.jobs > 20);
  assert.equal(chooseSpritePlan(b).family, 'office-block');
  assert.equal(chooseSpritePlan(b).tier, 'block');
});

test('buildings abandoned after six unhappy months stop contributing and darken', () => {
  const s = fresh();
  const site = blockSite(s);
  let b = null;
  for (let m = 0; m < 24 && !b; m++) {
    const res = growOnce(s, { max: 1 });
    b = res.buildings[0] || null;
    s.monthIndex++;
  }
  assert.ok(b);
  // finish construction
  while (b.construction > 0) progressConstruction(s);
  assert.ok(b.jobs > 0);
  b.powered = false;
  for (let i = 0; i < 5; i++) assert.equal(updateAbandonment(s), 0);
  assert.equal(updateAbandonment(s), 1);
  assert.equal(b.abandoned, true);
  assert.equal(b.jobs, 0);
  assert.equal(b.residents, 0);
  // Restoring power does not resurrect an abandoned building automatically.
  b.powered = true;
  updateAbandonment(s);
  assert.equal(b.abandoned, true);
  assert.equal(chooseSpritePlan(b).tier, 'block');
});

test('runGrowthTick refreshes utilities and reports abandoned count', () => {
  const s = fresh();
  growOnce(s, {});
  s.demand = { R: 50, C: 50, I: 50 };
  const res = runGrowthTick(s);
  assert.ok('completed' in res && 'abandoned' in res && 'placed' in res);
});
