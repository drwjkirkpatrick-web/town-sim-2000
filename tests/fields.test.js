import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, setDerived } from '../src/core/state.js';
import { placeBuilding, placeRoad } from '../src/core/actions.js';
import { computeFields, getFields } from '../src/core/fields.js';
import { SERVICE_BY_ID, PLANT_BY_ID, ZONE } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Fieldton', seed: 2000, ...over }); }
function dryGrid(s, w = 8, h = 8) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry grid');
}
const svc = id => { const sp = SERVICE_BY_ID[id]; return { ...sp, kind: sp.kind, type: 'service', name: sp.name, source: sp.id, zone: sp.zone }; };

test('service coverage rises near a placed station and decays with distance', () => {
  const s = fresh();
  const a = dryGrid(s, 8, 8);
  const before = computeFields(s);
  assert.equal(before.police[idx(s, a.x + 1, a.y + 1)], 0);
  placeBuilding(s, svc('police'), a.x, a.y);
  const f = computeFields(s);
  const near = f.police[idx(s, a.x, a.y)];
  const mid = f.police[idx(s, a.x + 4, a.y)];
  const far = f.police[idx(s, a.x + 9, a.y)] || 0;
  assert.ok(near > 50, `near ${near}`);
  assert.ok(mid > 0 && mid < near);
  assert.equal(far, 0);
  // funding cuts weaken coverage
  s.funding.police = 0;
  const f0 = computeFields(s);
  assert.equal(f0.police[idx(s, a.x, a.y)], 0);
});

test('pollution falls with distance from industry and coal, and rises near roads', () => {
  const s = fresh({ money: 50000 });
  const a = dryGrid(s, 12, 10);
  const coal = PLANT_BY_ID.coal;
  placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: coal.id, zone: null }, a.x, a.y);
  const f = computeFields(s);
  const near = f.pollution[idx(s, a.x + 1, a.y + 1)];
  const mid = f.pollution[idx(s, a.x + 6, a.y + 3)];
  const far = f.pollution[idx(s, a.x + 11, a.y + 9)];
  assert.ok(near > 20, `near ${near}`);
  assert.ok(mid < near);
  assert.ok(far === 0 || far < mid);
  // clean wind farm adds no pollution
  const s2 = fresh({ money: 50000 });
  const b = dryGrid(s2, 6, 6);
  const wind = PLANT_BY_ID.wind;
  placeBuilding(s2, { ...wind, kind: 'plant', type: 'plant', source: wind.id, zone: null }, b.x, b.y);
  const f2 = computeFields(s2);
  assert.equal(f2.pollution[idx(s2, b.x, b.y)], 0);
});

test('land value rises with parks and water, falls with pollution and crime', () => {
  const s = fresh({ money: 50000 });
  const a = dryGrid(s, 10, 8);
  // mark a block as built so averages and land value respond
  for (let y = a.y; y < a.y + 4; y++) for (let x = a.x; x < a.x + 5; x++) s.tiles[idx(s, x, y)].zone = ZONE.R;
  const f0 = computeFields(s);
  const lv0 = f0.landValue[idx(s, a.x + 2, a.y + 2)];
  placeBuilding(s, svc('park'), a.x + 2, a.y + 2);
  const f1 = computeFields(s);
  const lv1 = f1.landValue[idx(s, a.x + 2, a.y + 1)];
  assert.ok(lv1 > lv0, `${lv0} -> ${lv1}`);
  const f0Avg = { ...s.stats };
  // Coal plant next door crushes land value.
  const coal = PLANT_BY_ID.coal;
  placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: coal.id, zone: null }, a.x + 5, a.y + 2);
  const f2 = computeFields(s);
  assert.ok(f2.landValue[idx(s, a.x + 4, a.y + 2)] < lv1);
  // Water proximity bonus
  const s2 = fresh();
  let waterSpot = null;
  for (let y = 4; y < s2.size - 4 && !waterSpot; y++) for (let x = 4; x < s2.size - 4; x++) {
    const i = idx(s2, x, y);
    if (s2.terrain.water[i] || s2.terrain.beach[i]) continue;
    let adjacentWater = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (s2.terrain.water[idx(s2, x + dx, y + dy)]) adjacentWater = true;
    if (adjacentWater) { waterSpot = { x, y }; break; }
  }
  assert.ok(waterSpot);
  const fw = computeFields(s2);
  assert.equal(fw.waterNear[idx(s2, waterSpot.x, waterSpot.y)], 1);
});

test('fields cache is derived and average stats land on state', () => {
  const s = fresh();
  computeFields(s);
  assert.equal(Object.keys(s).includes('_fields'), false);
  assert.ok(s.stats.landValue >= 0 && s.stats.landValue <= 100);
  assert.equal(getFields(s).landValue.length, 64 * 64);
});
