import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, setDerived } from '../src/core/state.js';
import { placeBuilding, setZone, placeRoad, placeWire } from '../src/core/actions.js';
import { inspectTile } from '../src/core/query.js';
import { ZONE, SERVICE_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Queryton', seed: 2000, ...over }); }
function dryArea(s, w = 8, h = 8) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

test('inspectTile handles out-of-bounds, empty land, water, zones and roads', () => {
  const s = fresh();
  assert.equal(inspectTile(s, -1, 0), null);
  assert.equal(inspectTile(s, 999, 0), null);
  let w = null, land = null;
  for (let y = 0; y < s.size && (!w || !land); y++) for (let x = 0; x < s.size; x++) {
    const i = idx(s, x, y);
    if (!w && s.terrain.water[i]) w = { x, y };
    if (!land && !s.terrain.water[i] && !s.terrain.beach[i] && s.terrain.height[i] <= 1) land = { x, y };
  }
  const wi = inspectTile(s, w.x, w.y);
  assert.equal(wi.kind, 'water'); assert.equal(wi.water, true);
  const a = dryArea(s);
  setZone(s, a.x, a.y, ZONE.R, true);
  placeRoad(s, a.x + 1, a.y);
  placeWire(s, a.x, a.y + 1);
  const zi = inspectTile(s, a.x, a.y);
  assert.equal(zi.zoneKey, 'R'); assert.equal(zi.dense, true);
  assert.equal(zi.building, null);
  assert.ok(zi.reflection.length > 10);
  const ri = inspectTile(s, a.x + 1, a.y);
  assert.equal(ri.road, true); assert.equal(ri.zoneKey, null);
  const pi = inspectTile(s, a.x, a.y + 1);
  assert.equal(pi.wire, true);
});

test('inspectTile reports building stats, services and power/water flags', () => {
  const s = fresh({ money: 30000 });
  const a = dryArea(s, 8, 8);
  const sp = SERVICE_BY_ID.police;
  const r = placeBuilding(s, { ...sp, kind: 'police', type: 'service', name: sp.name, source: 'police', zone: 'police', radius: 8, upkeep: 45 }, a.x, a.y);
  setDerived(s, '_fields', { landValue: new Uint8Array(s.size * s.size).fill(55), pollution: new Uint8Array(s.size * s.size).fill(3), crime: new Uint8Array(s.size * s.size).fill(9), education: new Uint8Array(s.size * s.size).fill(20), healthIndex: new Uint8Array(s.size * s.size).fill(30), police: new Uint8Array(s.size * s.size).fill(80), fire: new Uint8Array(s.size * s.size).fill(10), park: new Uint8Array(s.size * s.size), transit: new Uint8Array(s.size * s.size) });
  setDerived(s, '_power', { tileGrid: new Uint8Array(s.size * s.size).fill(1), shortage: false, active: new Uint8Array(s.size * s.size), plantCount: 1, capacity: 600, load: 10, pct: 2 });
  setDerived(s, '_water', { tileGrid: new Uint8Array(s.size * s.size).fill(1), shortage: false, active: new Uint8Array(s.size * s.size), capacity: 160, load: 10, pct: 6 });
  r.building.powered = true; r.building.watered = true;
  const info = inspectTile(s, a.x, a.y);
  assert.equal(info.building.name, sp.name);
  assert.equal(info.building.radius, 8);
  assert.equal(info.building.upkeep, 45);
  assert.equal(info.power, true); assert.equal(info.watered, true);
  assert.equal(info.landValue, 55);
  assert.equal(info.crime, 9);
  assert.ok(info.police >= 80);
});
