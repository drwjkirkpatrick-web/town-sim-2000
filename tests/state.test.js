import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, tileAt, idx, isWaterAt } from '../src/core/state.js';
import { ZONE, COSTS, START_FUNDS } from '../src/core/catalog.js';
import {
  setZone, dezone, placeRoad, placeRail, placeWire, placePipe, bulldozeTile,
  raiseTile, lowerTile, plantTree, placeWater, placeBuilding, undo, applyToolAt,
  buildingAt, canAfford,
} from '../src/core/actions.js';

function fresh(over = {}) {
  return createCityState({ name: 'Testville', seed: 2000, difficulty: 'medium', ...over });
}
// A flat dry 10x10 patch found deterministically near the founding basin.
function drySpot(state, w = 1, h = 1, startX = 2, startY = 2) {
  for (let y = startY; y < state.size - h - 2; y++) for (let x = startX; x < state.size - w - 2; x++) {
    let dry = true;
    for (let yy = y; yy < y + h && dry; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(state, xx, yy);
      if (state.terrain.water[i] || state.terrain.beach[i]) { dry = false; break; }
    }
    if (dry) return { x, y };
  }
  throw new Error('no dry spot');
}

test('new city starts with difficulty funds and empty layers', () => {
  assert.equal(fresh({ difficulty: 'easy' }).money, START_FUNDS.easy);
  assert.equal(fresh({ difficulty: 'medium' }).money, START_FUNDS.medium);
  assert.equal(fresh({ difficulty: 'hard' }).money, START_FUNDS.hard);
  const s = fresh();
  assert.equal(s.tiles.length, 64 * 64);
  assert.equal(s.buildings.length, 0);
  assert.equal(s.monthIndex, 0);
  assert.equal(s.name, 'Testville');
  assert.deepEqual(s.taxRates, { R: 7, C: 7, I: 7 });
  assert.equal(s.demand.R, 34);
});

test('zoning charges light/dense prices, skips no-ops and respects occupancy', () => {
  const s = fresh();
  const { x, y } = drySpot(s);
  let r = setZone(s, x, y, ZONE.R, false);
  assert.equal(r.ok, true); assert.equal(r.cost, COSTS.zoneLight);
  assert.equal(s.money, 10000 - COSTS.zoneLight);
  assert.equal(tileAt(s, x, y).zone, ZONE.R);
  assert.equal(setZone(s, x, y, ZONE.R, false).changed, false);
  assert.equal(s.money, 10000 - COSTS.zoneLight);
  r = setZone(s, x, y, ZONE.R, true);
  assert.equal(r.cost, COSTS.zoneDense);
  assert.equal(tileAt(s, x, y).dense, true);
  r = setZone(s, x, y, ZONE.C, true);
  assert.equal(r.cost, COSTS.zoneDense);
  assert.equal(tileAt(s, x, y).zone, ZONE.C);
  r = dezone(s, x, y);
  assert.equal(r.cost, 0);
  assert.equal(tileAt(s, x, y).zone, ZONE.NONE);
  // water can never be zoned
  let w = null;
  for (let yy = 0; yy < s.size && !w; yy++) for (let xx = 0; xx < s.size; xx++) if (isWaterAt(s, xx, yy)) { w = { x: xx, y: yy }; break; }
  assert.equal(setZone(s, w.x, w.y, ZONE.I).reason, 'water');
  // cannot afford after draining the treasury
  const s2 = fresh({ money: 3 });
  assert.equal(setZone(s2, x, y, ZONE.R).reason, 'no-money');
  assert.equal(canAfford(s2, 5), false);
});

test('roads, bridges, rails, wires and pipes charge correctly and are no-ops twice', () => {
  const s = fresh();
  const { x, y } = drySpot(s);
  const r = placeRoad(s, x, y);
  assert.equal(r.cost, COSTS.road); assert.equal(tileAt(s, x, y).road, true);
  assert.equal(placeRoad(s, x, y).cost, 0);
  const land = drySpot(s, 2, 2, 20, 20);
  const b = placeRoad(s, land.x, land.y);
  assert.equal(tileAt(s, land.x, land.y).road, true);
  assert.equal(b.bridge, false);
  // find water for bridge
  let w = null;
  for (let yy = 0; yy < s.size && !w; yy++) for (let xx = 0; xx < s.size; xx++) if (isWaterAt(s, xx, yy)) { w = { x: xx, y: yy }; break; }
  const br = placeRoad(s, w.x, w.y);
  assert.equal(br.ok, true); assert.equal(br.bridge, true); assert.equal(br.cost, COSTS.road + COSTS.roadBridge);
  assert.equal(tileAt(s, w.x, w.y).bridge, true);
  const rail = placeRail(s, x + 1, y);
  assert.equal(rail.cost, COSTS.rail);
  assert.equal(placeWire(s, x + 2, y).cost, COSTS.wire);
  assert.equal(placePipe(s, x + 3, y).cost, COSTS.pipe);
  // wires may cross roads; a second wire on the same tile is a no-op
  assert.equal(placeWire(s, x, y).changed, true);
  assert.equal(placeWire(s, x, y).changed, false);
});

test('building placement reserves footprints, validates and bulldozes whole buildings', () => {
  const s = fresh();
  const { x, y } = drySpot(s, 2, 2);
  const spec = { kind: 'police', id: 'police', name: 'Police Station', w: 2, h: 2, cost: 500, upkeep: 45, radius: 8 };
  const r = placeBuilding(s, spec, x, y);
  assert.equal(r.ok, true); assert.equal(r.cost, 500);
  assert.equal(r.building.id, 1);
  for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) {
    assert.equal(tileAt(s, xx, yy).building, 1);
    assert.equal(buildingAt(s, xx, yy).name, 'Police Station');
  }
  assert.equal(placeBuilding(s, spec, x + 1, y + 1).reason, 'occupied');
  assert.equal(placeBuilding(s, spec, -1, 0).reason, 'out-of-bounds');
  let w = null;
  for (let yy = 0; yy < s.size && !w; yy++) for (let xx = 0; xx < s.size; xx++) if (isWaterAt(s, xx, yy)) { w = { x: xx, y: yy }; break; }
  assert.equal(placeBuilding(s, spec, w.x, w.y).reason, 'water');
  const cashBefore = s.money;
  const bd = bulldozeTile(s, x, y);
  assert.equal(bd.ok, true); assert.equal(bd.cost, COSTS.bulldoze * 4);
  assert.equal(s.money, cashBefore - COSTS.bulldoze * 4);
  assert.equal(s.buildings.length, 0);
  for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) assert.equal(tileAt(s, xx, yy).building, null);
  // insufficient funds refuses building
  const poor = fresh({ money: 10 });
  assert.equal(placeBuilding(poor, spec, drySpot(poor, 2, 2).x, drySpot(poor, 2, 2).y).reason, 'no-money');
});

test('bulldozer clears mixed layers and charges once', () => {
  const s = fresh();
  const { x, y } = drySpot(s);
  setZone(s, x, y, ZONE.R, false);
  placeRoad(s, x, y);
  placeWire(s, x, y);
  placePipe(s, x, y);
  const before = s.money;
  const r = bulldozeTile(s, x, y);
  assert.equal(r.ok, true); assert.equal(r.cost, COSTS.bulldoze);
  assert.equal(s.money, before - COSTS.bulldoze);
  const t = tileAt(s, x, y);
  assert.equal(t.zone, ZONE.NONE); assert.equal(t.road, false); assert.equal(t.wire, false); assert.equal(t.pipe, false);
  assert.equal(bulldozeTile(s, x, y).changed, false);
});

test('undo restores money, tiles, buildings and terrain', () => {
  const s = fresh();
  const { x, y } = drySpot(s, 2, 2);
  placeBuilding(s, { kind: 'fire', name: 'Fire Station', w: 2, h: 2, cost: 500 }, x, y);
  assert.equal(s.buildings.length, 1);
  setZone(s, x + 3, y, ZONE.C, true);
  const snapshotMoney = s.money;
  const h0 = s.terrain.height[idx(s, x + 4, y)];
  if (h0 < 7) raiseTile(s, x + 4, y);
  assert.equal(undo(s), true);
  assert.equal(s.money, snapshotMoney);
  assert.equal(s.terrain.height[idx(s, x + 4, y)], h0);
  assert.equal(tileAt(s, x + 3, y).zone, ZONE.C);
  assert.equal(s.buildings.length, 1);
  assert.equal(undo(s), false);
});

test('terrain primitives validate and mutate height, trees and water', () => {
  const s = fresh();
  const { x, y } = drySpot(s, 3, 3);
  const i = idx(s, x, y);
  const h = s.terrain.height[i];
  if (h < 7) assert.equal(raiseTile(s, x, y).ok, true);
  assert.equal(s.terrain.height[i], Math.min(7, h + 1));
  if (h > 0) assert.equal(lowerTile(s, x, y).ok, true);
  assert.equal(plantTree(s, x + 1, y).cost, COSTS.tree);
  assert.equal(s.terrain.tree[idx(s, x + 1, y)], 1);
  // occupied tiles reject terraforming
  placeBuilding(s, { kind: 'park', name: 'Park', w: 1, h: 1, cost: 100 }, x + 2, y);
  assert.equal(raiseTile(s, x + 2, y).reason, 'occupied');
  // place water needs level ground
  let flat = null;
  for (let yy = 2; yy < s.size - 2 && !flat; yy++) for (let xx = 2; xx < s.size - 2; xx++) {
    const ii = idx(s, xx, yy);
    const tt = tileAt(s, xx, yy);
    if (!s.terrain.water[ii] && !s.terrain.beach[ii] && s.terrain.height[ii] === 0 && !tt.zone && !tt.road && !tt.rail && !tt.wire && !tt.pipe && !tt.building) { flat = { x: xx, y: yy }; break; }
  }
  assert.ok(flat);
  assert.equal(placeWater(s, flat.x, flat.y).ok, true);
  assert.equal(s.terrain.water[idx(s, flat.x, flat.y)], 1);
  assert.equal(placeWater(s, flat.x, flat.y).reason, 'water');
});

test('applyToolAt dispatches by tool id', () => {
  const s = fresh();
  const { x, y } = drySpot(s, 2, 2);
  assert.equal(applyToolAt(s, 'zone-r', x, y, { dense: true }).ok, true);
  assert.equal(tileAt(s, x, y).zone, ZONE.R);
  assert.equal(tileAt(s, x, y).dense, true);
  assert.equal(applyToolAt(s, 'road', x + 1, y).ok, true);
  assert.equal(applyToolAt(s, 'nonsense', x, y).reason, 'unknown-tool');
});
