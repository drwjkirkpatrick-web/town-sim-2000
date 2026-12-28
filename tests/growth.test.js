import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt } from '../src/core/state.js';
import { placeBuilding, placeWire, placeRoad, setZone, placePipe, bulldozeTile } from '../src/core/actions.js';
import { computePower } from '../src/core/power.js';
import { computeWater, isNearWater } from '../src/core/water.js';
import { eligibleForGrowth, growOnce, runGrowthTick, progressConstruction } from '../src/core/growth.js';
import { PLANT_BY_ID, ZONE, PUMP } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Growville', seed: 2000, ...over }); }
function dryArea(s, w = 10, h = 10) {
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
// Build a wind farm + wire row + road row; zone tiles sit between wire and road.
function gridSite(s) {
  const a = dryArea(s, 10, 6);
  const wind = PLANT_BY_ID.wind;
  const pr = placeBuilding(s, { ...wind, kind: 'plant', type: 'plant', source: wind.id, zone: null }, a.x, a.y);
  assert.equal(pr.ok, true);
  // wires across row a.y+1 from plant's right neighbour to a.x+7
  for (let x = a.x + 2; x <= a.x + 8; x++) assert.equal(placeWire(s, x, a.y + 1).ok, true);
  // zones at row a.y+2, columns a.x+3..a.x+7
  // roads at row a.y+3, same columns
  for (let x = a.x + 3; x <= a.x + 7; x++) assert.equal(placeRoad(s, x, a.y + 3).ok, true);
  computePower(s);
  return { a, zoneXY: [a.x + 3, a.y + 2], cols: [a.x + 3, a.x + 4, a.x + 5, a.x + 6, a.x + 7] };
}

test('unpowered or roadless zones never grow', () => {
  const s = fresh();
  const a = dryArea(s, 6, 4);
  setZone(s, a.x, a.y, ZONE.R, false);
  computePower(s); computeWater(s);
  s.demand = { R: 90, C: 90, I: 90 };
  assert.equal(eligibleForGrowth(s, a.x, a.y).reason, 'no-road');
  placeRoad(s, a.x, a.y + 1);
  assert.equal(eligibleForGrowth(s, a.x, a.y).reason, 'no-power');
  assert.equal(growOnce(s).placed, 0);
  for (let m = 0; m < 10; m++) { s.monthIndex++; assert.equal(growOnce(s).placed, 0); }
  assert.equal(s.buildings.length, 0);
});

test('a powered road-connected zone in demand develops within a few months', () => {
  const s = fresh();
  const site = gridSite(s);
  for (const x of site.cols) setZone(s, x, site.a.y + 2, ZONE.R, false);
  s.demand = { R: 70, C: 20, I: 20 };
  computePower(s); computeWater(s);
  assert.equal(eligibleForGrowth(s, site.cols[0], site.a.y + 2).ok, true);
  let placed = 0, completed = 0;
  for (let m = 0; m < 12 && placed === 0; m++) {
    const res = runGrowthTick(s, { skipRefresh: true });
    placed += res.placed; completed += res.completed;
    s.monthIndex++;
  }
  assert.ok(placed >= 1, 'at least one building broke ground');
  // Let construction finish
  for (let m = 0; m < 4; m++) {
    const res = runGrowthTick(s, { skipRefresh: true });
    placed += res.placed; completed += res.completed; s.monthIndex++;
  }
  const grown = s.buildings.filter(b => b.source === 'growth');
  assert.ok(grown.length >= 1);
  const ready = grown.filter(b => b.construction === 0);
  assert.ok(ready.length >= 1);
  assert.ok(ready[0].residents > 0);
  assert.equal(tileAt(s, ready[0].x, ready[0].y).building, ready[0].id);
  assert.equal(tileAt(s, ready[0].x, ready[0].y).zone, ZONE.R);
});

test('dense zones require water service before they can grow', () => {
  const s = fresh();
  const site = gridSite(s);
  const x = site.cols[0], y = site.a.y + 2;
  setZone(s, x, y, ZONE.C, true);
  s.demand = { R: 20, C: 90, I: 20 };
  computePower(s); computeWater(s);
  assert.equal(eligibleForGrowth(s, x, y).reason, 'no-water');
  // Find a shoreline spot for a pump and force it live for this water-only test.
  let sh = null;
  for (let yy = 4; yy < s.size - 4 && !sh; yy++) for (let xx = 4; xx < s.size - 4; xx++) {
    const i = idx(s, xx, yy);
    if (isNearWater(s, xx, yy, 2) && !s.terrain.water[i] && !s.terrain.beach[i] && s.terrain.height[i] === 0) { sh = { x: xx, y: yy }; break; }
  }
  assert.ok(sh);
  const pump = placeBuilding(s, { ...PUMP, kind: 'pump', type: 'water', name: PUMP.name, source: 'pump', zone: null }, sh.x, sh.y);
  assert.equal(pump.ok, true);
  computePower(s);
  pump.building.powered = true;
  placePipe(s, sh.x + 1, sh.y);
  // Put a pipe next to the dense zone tile directly (water grid only needs adjacency).
  placePipe(s, x, y + 1); // road tile below; pipes can run under roads
  // Connect that pipe to the pump? simulate by directly marking active? Instead connect with pipes along a path is long;
  // verify water demand logic by setting a tower adjacent to both? Simpler: place pipe chain from pump to zone.
  // (We already tested connectivity in water.test.js; here force water cache via a pipe next to pump + manual active.)
  computeWater(s);
  // Directly link: add a powered pipe path by marking the zone's pipe active only if network connects; otherwise place a water tower next to zone and power it.
  // A powered water tower next to the zone provides capacity + local main; wire it to the wind farm.
  const tower = placeBuilding(s, { id:'tower', kind:'water-tower', type:'water', name:'Water Tower', w:1, h:1, cost:0, upkeep:8, capacity:80, source:'tower' }, x - 1, y + 1);
  // x-1,y+1 is a clear tile beside road; force power + capacity for this eligibility test.
  computePower(s);
  if (tower.ok) tower.building.powered = true;
  computeWater(s);
  // If the tower site was blocked, fall back to forcing the pump's local grid via an adjacent tower attempt at x+1.
  if (!tower.ok) {
    const t2 = placeBuilding(s, { id:'tower', kind:'water-tower', type:'water', name:'Water Tower', w:1, h:1, cost:0, upkeep:8, capacity:80, source:'tower' }, x + 1, y + 1);
    computePower(s); if (t2.ok) t2.building.powered = true; computeWater(s);
  }
  // With a powered tower near the zone, a pipe at the road below should be active.
  placePipe(s, x, y + 1);
  if (tower.ok) tower.building.powered = true;
  computeWater(s);
  const el = eligibleForGrowth(s, x, y);
  assert.equal(el.ok, true, JSON.stringify(el));
  let placed = 0;
  for (let m = 0; m < 20 && !placed; m++) { s.monthIndex++; placed += growOnce(s).placed; }
  assert.ok(placed >= 1);
  const b = s.buildings.find(b => b.source === 'growth');
  assert.equal(b.dense, undefined); // not stored; check zone flag
  assert.equal(tileAt(s, b.x, b.y).dense, true);
});

test('low demand pauses growth; construction takes months; bulldoze frees the tile', () => {
  const s = fresh();
  const site = gridSite(s);
  setZone(s, site.cols[0], site.a.y + 2, ZONE.I, false);
  s.demand = { R: 20, C: 20, I: 3 };
  computePower(s); computeWater(s);
  assert.equal(eligibleForGrowth(s, site.cols[0], site.a.y + 2).reason, 'no-demand');
  s.demand.I = 80;
  let placed = 0;
  for (let m = 0; m < 20 && !placed; m++) { s.monthIndex++; placed += growOnce(s).placed; }
  assert.equal(placed, 1);
  const b = s.buildings.find(b => b.source === 'growth');
  assert.equal(b.construction, 1);
  assert.equal(b.jobs, 0);
  assert.equal(progressConstruction(s), 1);
  assert.equal(b.construction, 0);
  assert.ok(b.jobs > 0);
  const id = b.id;
  assert.equal(bulldozeTile(s, b.x, b.y).ok, true);
  assert.equal(tileAt(s, b.x, b.y).building, null);
  assert.equal(s.buildings.some(b => b.id === id), false);
  // zone flag survives a bulldoze? actions clears zone, so re-zone first.
  assert.equal(tileAt(s, b.x, b.y).zone, ZONE.NONE);
});
