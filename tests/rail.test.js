import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt, isWaterAt } from '../src/core/state.js';
import { placeRail, placeBuilding, placeWire, setZone, placeRoad } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeFields } from '../src/core/fields.js';
import { railMask } from '../src/core/networks.js';
import { eligibleForGrowth, stationWithin } from '../src/core/growth.js';
import { COSTS, STATION, PLANT_BY_ID, ZONE } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Railton', seed: 2000, ...over }); }
function dryArea(s, w = 10, h = 8) {
  for (let y = 5; y < s.size - h - 5; y++) for (let x = 5; x < s.size - w - 5; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

test('rail lays continuous track, auto-connects and bridges water', () => {
  const s = fresh();
  const a = dryArea(s, 5, 2);
  assert.equal(placeRail(s, a.x, a.y).cost, COSTS.rail);
  assert.equal(placeRail(s, a.x + 1, a.y).cost, COSTS.rail);
  assert.equal(railMask(s, a.x, a.y) & 2, 2);
  assert.equal(railMask(s, a.x + 1, a.y) & 8, 8);
  assert.equal(placeRail(s, a.x, a.y).changed, false);
  let w = null;
  for (let y = 0; y < s.size && !w; y++) for (let x = 0; x < s.size; x++) if (isWaterAt(s, x, y)) { w = { x, y }; break; }
  const br = placeRail(s, w.x, w.y);
  assert.equal(br.cost, COSTS.rail + COSTS.railBridge);
  assert.equal(tileAt(s, w.x, w.y).bridge, true);
});

test('station footprint, cost, upkeep, radius and transit coverage', () => {
  const s = fresh({ money: 30000 });
  const a = dryArea(s, 8, 8);
  const r = placeBuilding(s, { ...STATION, kind: 'rail-station', type: 'transit', name: STATION.name, source: 'station', zone: 'transit' }, a.x, a.y);
  assert.equal(r.ok, true);
  assert.equal(r.cost, STATION.cost);
  assert.equal(r.building.upkeep, STATION.upkeep);
  assert.equal(r.building.radius, STATION.radius);
  assert.equal(r.building.serviceZone, 'transit');
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) assert.equal(tileAt(s, a.x + dx, a.y + dy).building, r.building.id);
  const f = computeFields(s);
  const near = f.transit[idx(s, a.x + 3, a.y + 1)];
  const far = f.transit[idx(s, a.x + 15, a.y + 10)] || 0;
  assert.ok(near > 0, `near ${near}`);
  assert.equal(far, 0);
  // station lifts land value nearby
  assert.ok(f.landValue[idx(s, a.x + 3, a.y + 1)] >= 46);
});

test('a nearby station gives commute access to a zone without a road', () => {
  const s = fresh({ money: 30000 });
  const a = dryArea(s, 10, 8);
  // wind farm + wires power the zone; no roads anywhere nearby
  const wind = PLANT_BY_ID.wind;
  assert.equal(placeBuilding(s, { ...wind, kind: 'plant', type: 'plant', source: 'wind', zone: null }, a.x, a.y).ok, true);
  for (let x = a.x + 2; x <= a.x + 7; x++) assert.equal(placeWire(s, x, a.y + 1).ok, true);
  setZone(s, a.x + 5, a.y + 2, ZONE.R, false);
  computePower(s);
  assert.equal(stationWithin(s, a.x + 5, a.y + 2), false);
  assert.equal(eligibleForGrowth(s, a.x + 5, a.y + 2).reason, 'no-road');
  // station at a.x+3,a.y+2 is within 3 tiles of the zone at a.x+5,a.y+2
  const station = placeBuilding(s, { ...STATION, kind: 'rail-station', type: 'transit', name: STATION.name, source: 'station', zone: 'transit' }, a.x + 3, a.y + 2);
  assert.equal(station.ok, true);
  assert.equal(stationWithin(s, a.x + 5, a.y + 2), true);
  computePower(s);
  s.demand = { R: 80, C: 20, I: 20 };
  assert.equal(eligibleForGrowth(s, a.x + 5, a.y + 2).ok, true);
});
