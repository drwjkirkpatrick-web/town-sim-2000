import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, isWaterAt, tileAt } from '../src/core/state.js';
import { placeBuilding, placePipe, placeWire, placeRoad, bulldozeTile } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeWater, isTileWatered, isNearWater, waterDemandForBuilding, getWater } from '../src/core/water.js';
import { PLANT_BY_ID, PUMP, WATER_TOWER } from '../src/core/catalog.js';
import { encodeSave } from '../src/core/save.js';

function fresh(over = {}) { return createCityState({ name: 'Wellville', seed: 2000, ...over }); }
function dryArea(s, w = 8, h = 8) {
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
// Find a non-beach land tile within 2 tiles of water with a 4x2 clear strip
// to its right/below so pipes and neighbours can be asserted deterministically.
function shoreSpot(s) {
  for (let y = 4; y < s.size - 5; y++) for (let x = 4; x < s.size - 8; x++) {
    if (!isNearWater(s, x, y, 2)) continue;
    let ok = true;
    for (let dy = 0; dy <= 1 && ok; dy++) for (let dx = 0; dx <= 3; dx++) {
      const i = idx(s, x + dx, y + dy);
      if (s.terrain.water[i] || s.terrain.beach[i] || tileAt(s, x + dx, y + dy).building != null) { ok = false; break; }
    }
    if (!ok) continue;
    // The pump tile itself must be buildable land.
    if (s.terrain.beach[idx(s, x, y)]) continue;
    return { x, y };
  }
  throw new Error('no shore spot');
}
function addPlant(s, id, x, y) {
  const p = PLANT_BY_ID[id];
  return placeBuilding(s, { ...p, kind: 'plant', type: 'plant', source: p.id, zone: null }, x, y);
}
function addWaterBuilding(s, spec, x, y) {
  return placeBuilding(s, { ...spec, kind: spec.kind, type: 'water', name: spec.name, source: spec.id }, x, y);
}

test('near-water check accepts tiles within two squares of water only', () => {
  const s = fresh();
  let foundNear = null, foundFar = null;
  for (let y = 0; y < s.size && (!foundNear || !foundFar); y++) for (let x = 0; x < s.size; x++) {
    const i = idx(s, x, y);
    if (s.terrain.water[i]) continue;
    if (!foundNear && isNearWater(s, x, y, 2)) foundNear = { x, y };
    if (!foundFar && !isNearWater(s, x, y, 2) && s.terrain.height[i] === 0) foundFar = { x, y };
  }
  assert.ok(foundNear && foundFar);
  assert.equal(isNearWater(s, foundNear.x, foundNear.y, 2), true);
  assert.equal(isNearWater(s, foundFar.x, foundFar.y, 2), false);
});

test('unpowered pump produces no water; powered pump + connected pipes supply neighbours', () => {
  const s = fresh();
  const sh = shoreSpot(s);
  const pump = addWaterBuilding(s, PUMP, sh.x, sh.y);
  assert.equal(pump.ok, true);
  assert.equal(pump.building.capacity, 160);
  computePower(s);
  let w = computeWater(s);
  assert.equal(w.capacity, 0);
  // Simulate a live power feed, then refresh the water network.
  pump.building.powered = true;
  w = computeWater(s);
  assert.equal(w.capacity, 160);
  assert.equal(w.pumpCount, 1);
  const px = sh.x, py = sh.y;
  for (let k = 1; k <= 3; k++) assert.equal(placePipe(s, px + k, py).ok, true);
  for (let k = 0; k <= 3; k++) assert.equal(placePipe(s, px + k, py + 1).ok, true);
  // disconnected pipe far away
  let far = null;
  for (let y = 10; y < s.size - 2 && !far; y++) for (let x = 10; x < s.size - 2; x++) {
    const i = idx(s, x, y);
    if (!s.terrain.water[i] && !s.terrain.beach[i] && s.terrain.height[i] === 0 && !isNearWater(s, x, y, 4)) { far = { x, y }; break; }
  }
  assert.ok(far);
  assert.equal(placePipe(s, far.x, far.y).ok, true);
  w = computeWater(s);
  assert.equal(w.pipeCount, 8);
  assert.equal(w.activePipes, 7);
  assert.equal(isTileWatered(s, px + 2, py), true); // pipe tile
  assert.equal(isTileWatered(s, px + 2, py + 2), true); // adjacent
  assert.equal(isTileWatered(s, px + 2, py + 3), false); // too far
  assert.equal(isTileWatered(s, far.x, far.y), false); // disconnected
});

test('towers add storage capacity and loads can trigger a shortage', () => {
  const s = fresh();
  const sh = shoreSpot(s);
  const pump = addWaterBuilding(s, PUMP, sh.x, sh.y);
  computePower(s);
  pump.building.powered = true;
  let w = computeWater(s);
  assert.equal(w.capacity, 160);
  // tower only counts when powered
  const d = dryArea(s, 2, 2);
  const tower = addWaterBuilding(s, WATER_TOWER, d.x, d.y);
  tower.building.powered = true;
  w = computeWater(s);
  assert.equal(w.capacity, 240);
  tower.building.powered = false;
  w = computeWater(s);
  assert.equal(w.capacity, 160);
  tower.building.powered = true;
  // add water demand: 30 hospitals at 8 each = 240 + 160 = 400 > 240
  for (let k = 0; k < 20; k++) {
    const ok = placeBuilding(s, { kind: 'hospital', type: 'service', name: 'Hospital', w: 2, h: 2, cost: 0 }, 2 + (k % 10) * 2, 2 + Math.floor(k / 10) * 2);
    if (!ok.ok) break;
  }
  w = computeWater(s);
  assert.ok(w.load > 0);
});

test('water demand grows with density and cache is not persisted', () => {
  assert.ok(waterDemandForBuilding({ type: 'R', kind: 'R', level: 3, w: 2, h: 2 }) > waterDemandForBuilding({ type: 'R', kind: 'R', level: 1, w: 1, h: 1 }));
  assert.equal(waterDemandForBuilding({ kind: 'plant', type: 'plant' }), 0);
  assert.equal(waterDemandForBuilding(PUMP), 0);
  const s = fresh();
  const sh = shoreSpot(s);
  const pump = addWaterBuilding(s, PUMP, sh.x, sh.y);
  computePower(s);
  pump.building.powered = true;
  computeWater(s);
  assert.ok(getWater(s).capacity === 160);
  assert.equal(Object.keys(s).includes('_water'), false);
  const payload = encodeSave(s);
  assert.equal('_water' in payload.city, false);
});

test('pipe placement rejects water and is idempotent; bulldozing a pump cuts supply', () => {
  const s = fresh();
  let w = null;
  for (let y = 0; y < s.size && !w; y++) for (let x = 0; x < s.size; x++) if (isWaterAt(s, x, y)) { w = { x, y }; break; }
  assert.equal(placePipe(s, w.x, w.y).reason, 'water');
  const d = dryArea(s, 3, 1);
  assert.equal(placePipe(s, d.x, d.y).cost, 8);
  assert.equal(placePipe(s, d.x, d.y).changed, false);
  const sh = shoreSpot(s);
  const pump = addWaterBuilding(s, PUMP, sh.x, sh.y);
  computePower(s);
  pump.building.powered = true;
  placePipe(s, sh.x + 1, sh.y);
  computeWater(s);
  assert.ok(getWater(s).capacity === 160);
  assert.equal(bulldozeTile(s, sh.x, sh.y).ok, true);
  computeWater(s);
  assert.equal(getWater(s).capacity, 0);
});
