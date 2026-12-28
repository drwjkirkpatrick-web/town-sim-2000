import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt } from '../src/core/state.js';
import { placeBuilding, bulldozeTile } from '../src/core/actions.js';
import { SERVICES, SERVICE_BY_ID } from '../src/core/catalog.js';
import { chooseSpritePlan } from '../src/render/buildingSprites.js';

function fresh(over = {}) { return createCityState({ name: 'Civicville', seed: 2000, ...over }); }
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
function specFor(id) {
  const s = SERVICE_BY_ID[id];
  return { ...s, kind: s.kind, type: 'service', name: s.name, source: s.id, zone: s.zone };
}

test('every service reserves its footprint, cost, upkeep and radius', () => {
  const s = fresh({ money: 50000 });
  const a = dryGrid(s, 8, 8);
  const placements = [
    ['police', a.x, a.y], ['fire', a.x + 2, a.y], ['school', a.x + 4, a.y], ['hospital', a.x + 6, a.y],
    ['stadium', a.x, a.y + 2], ['park', a.x + 3, a.y + 5],
  ];
  let spent = 0;
  for (const [id, x, y] of placements) {
    const spec = specFor(id);
    const r = placeBuilding(s, spec, x, y);
    assert.equal(r.ok, true, `${id}: ${r.reason}`);
    assert.equal(r.cost, spec.cost);
    spent += spec.cost;
    assert.equal(r.building.w, spec.w); assert.equal(r.building.h, spec.h);
    assert.equal(r.building.upkeep, spec.upkeep);
    assert.equal(r.building.radius, spec.radius);
    assert.equal(r.building.serviceZone, spec.zone);
    for (let yy = y; yy < y + spec.h; yy++) for (let xx = x; xx < x + spec.w; xx++) assert.equal(tileAt(s, xx, yy).building, r.building.id);
  }
  assert.equal(s.money, 50000 - spent);
  assert.equal(s.buildings.length, 6);
  // all distinct buildings
  assert.equal(new Set(s.buildings.map(b => b.name)).size, 6);
});

test('service placement rejects overlaps, water, out-of-bounds and empty pockets', () => {
  const s = fresh();
  const a = dryGrid(s, 6, 6);
  const police = specFor('police');
  assert.equal(placeBuilding(s, police, a.x, a.y).ok, true);
  assert.equal(placeBuilding(s, police, a.x + 1, a.y + 1).reason, 'occupied');
  assert.equal(placeBuilding(s, police, -1, 0).reason, 'out-of-bounds');
  // find water
  let w = null;
  for (let y = 0; y < s.size && !w; y++) for (let x = 0; x < s.size; x++) if (s.terrain.water[idx(s, x, y)]) { w = { x, y }; break; }
  assert.equal(placeBuilding(s, police, w.x, w.y).reason, 'water');
  // insufficient funds
  const poor = fresh({ money: 100 });
  const a2 = dryGrid(poor, 4, 4);
  assert.equal(placeBuilding(poor, specFor('hospital'), a2.x, a2.y).reason, 'no-money');
  // bulldozing clears all tiles and removes from list
  const b = s.buildings[0];
  assert.equal(bulldozeTile(s, a.x, a.y).ok, true);
  assert.equal(s.buildings.length, 0);
  assert.equal(tileAt(s, a.x + 1, a.y + 1).building, null);
  assert.equal(bulldozeTile(s, a.x, a.y).changed, false);
});

test('catalog services produce distinct civic sprite plans', () => {
  const plans = new Set();
  for (const id of ['police', 'fire', 'school', 'hospital', 'park', 'stadium']) {
    const p = chooseSpritePlan({ kind: id, type: 'service', w: SERVICE_BY_ID[id].w, h: SERVICE_BY_ID[id].h });
    assert.equal(p.tier, 'civic');
    assert.equal(p.family, id);
    plans.add(p.family);
  }
  assert.equal(plans.size, 6);
  assert.equal(SERVICES.length, 6);
});
