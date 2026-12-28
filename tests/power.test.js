import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, isWaterAt } from '../src/core/state.js';
import { placeBuilding, placeWire, setZone, bulldozeTile, removeBuilding } from '../src/core/actions.js';
import { computePower, isTilePowered, getPower, powerDemandForBuilding, WIRE_LOAD } from '../src/core/power.js';
import { PLANT_BY_ID, ZONE } from '../src/core/catalog.js';
import { encodeSave } from '../src/core/save.js';

function fresh(over = {}) { return createCityState({ name: 'Wattville', seed: 2000, ...over }); }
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
function addPlant(s, id, x, y) {
  const p = PLANT_BY_ID[id];
  return placeBuilding(s, { ...p, kind: 'plant', type: 'plant', source: p.id, zone: null }, x, y);
}

test('no plants means no power, even with wires', () => {
  const s = fresh();
  const a = dryArea(s);
  placeWire(s, a.x, a.y); placeWire(s, a.x + 1, a.y);
  const p = computePower(s);
  assert.equal(p.capacity, 0); assert.equal(p.plantCount, 0);
  assert.equal(isTilePowered(s, a.x, a.y), false);
  assert.equal(p.load, 0);
});

test('plant powers wires via flood fill and adjacent tiles only', () => {
  const s = fresh();
  const a = dryArea(s, 12, 10);
  const px = a.x + 1, py = a.y + 1;
  const res = addPlant(s, 'coal', px, py);
  assert.equal(res.ok, true);
  // wire starts adjacent to plant's right edge, runs 4 tiles east, then turns south
  placeWire(s, px + 3, py);
  placeWire(s, px + 4, py); placeWire(s, px + 5, py); placeWire(s, px + 6, py);
  placeWire(s, px + 6, py + 1);
  // disconnected wire far away
  placeWire(s, px + 9, py + 4);
  const p = computePower(s);
  assert.equal(p.capacity, 600);
  assert.equal(p.plantCount, 1);
  assert.equal(isTilePowered(s, px + 3, py), true);
  assert.equal(isTilePowered(s, px + 7, py), true); // adjacent to wire
  assert.equal(isTilePowered(s, px + 8, py), false); // 2 tiles away
  assert.equal(isTilePowered(s, px + 9, py + 4), false); // disconnected wire
  assert.equal(isTilePowered(s, px + 9, py + 5), false);
  assert.equal(p.wireCount, 6);
  assert.equal(p.load, 5 * WIRE_LOAD);
});

test('zones become powered only when adjacent to a powered wire or plant', () => {
  const s = fresh();
  const a = dryArea(s, 12, 10);
  const px = a.x + 1, py = a.y + 1;
  addPlant(s, 'wind', px, py); // 2x2 occupies px..px+1, py..py+1
  placeWire(s, px + 2, py + 1); // adjacent to plant? px+2,py+1 right of plant cell px+1,py+1 yes
  placeWire(s, px + 3, py + 1);
  computePower(s);
  const zx = px + 3, zy = py + 2; // adjacent to wire at px+3,py+1
  setZone(s, zx, zy, ZONE.R, false);
  setZone(s, px + 5, py + 3, ZONE.R, false);
  assert.equal(isTilePowered(s, zx, zy), true);
  assert.equal(isTilePowered(s, px + 5, py + 3), false);
  const p = computePower(s);
  assert.equal(p.capacity, 90);
  assert.equal(isTilePowered(s, zx, zy), true);
});

test('load grows with buildings and a capacity shortage marks everything unpowered', () => {
  const s = fresh();
  const a = dryArea(s, 14, 12);
  // 2x2 wind farm gives 90
  addPlant(s, 'wind', a.x, a.y);
  // wire across the row below the plant footprint, connected at a.x, a.y+2
  for (let k = 0; k < 8; k++) placeWire(s, a.x + k, a.y + 2);
  computePower(s);
  assert.equal(s.stats.powerCapacity, 90);
  // Eight 2x2 dense homes draw 12 each; plus wires = 100 > 90 MW.
  let first = null;
  for (let k = 0; k < 8; k++) {
    const r = placeBuilding(s, { kind: 'R', type: 'R', name: 'Block', w: 2, h: 2, cost: 0, level: 3 }, a.x + (k % 4) * 2, a.y + 3 + Math.floor(k / 4) * 2);
    assert.equal(r.ok, true);
    if (!first) first = r.building;
  }
  let p = computePower(s);
  assert.ok(p.load > 90, `load ${p.load}`);
  assert.equal(p.shortage, true);
  assert.equal(isTilePowered(s, a.x, a.y + 2), false);
  assert.equal(first.powered, false);
  // Remove one home -> load drops to 88, back under capacity.
  removeBuilding(s, first);
  p = computePower(s);
  assert.equal(p.shortage, false);
  assert.equal(isTilePowered(s, a.x, a.y + 2), true);
  assert.equal(bulldozeTile(s, a.x + 2, a.y + 3).ok, true);
});

test('power demand helper is sensible and power cache is not saved', () => {
  assert.equal(powerDemandForBuilding({ kind: 'plant', type: 'plant' }), 0);
  assert.ok(powerDemandForBuilding({ kind: 'R', type: 'R', level: 1, w: 1, h: 1 }) > 0);
  assert.ok(powerDemandForBuilding({ kind: 'C', type: 'C', level: 3, w: 2, h: 2 }) > powerDemandForBuilding({ kind: 'C', type: 'C', level: 1, w: 1, h: 1 }));
  const s = fresh();
  addPlant(s, 'coal', dryArea(s).x, dryArea(s).y);
  computePower(s);
  assert.ok(getPower(s).capacity === 600);
  assert.equal(Object.keys(s).includes('_power'), false);
  const payload = encodeSave(s);
  assert.equal('_power' in payload.city, false);
  assert.equal('_power' in JSON.parse(JSON.stringify(payload.city)), false);
});
