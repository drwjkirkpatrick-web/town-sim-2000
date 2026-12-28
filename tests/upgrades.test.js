import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, tileAt } from '../src/core/state.js';
import { placeBuilding, upgradeBuilding, undo } from '../src/core/actions.js';
import { upgradeCost, isUpgradable, upgradeBlockReason, upgradeEffectLabel } from '../src/core/upgrades.js';
import { inspectTile } from '../src/core/query.js';
import { computePower } from '../src/core/power.js';
import { PLANT_BY_ID, SERVICE_BY_ID } from '../src/core/catalog.js';
import { renderedBuildingIds } from '../src/render/buildingSprites.js';

function drySpot(s, w, h) {
  for (let y = 2; y < s.size - h - 2; y++) for (let x = 2; x < s.size - w - 2; x++) {
    let ok = true;
    for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w; dx++) {
      const i = (y + dy) * s.size + x + dx;
      if (s.terrain.water[i] || s.terrain.beach[i] || tileAt(s, x + dx, y + dy).building != null) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry spot');
}

function addResidence(s, x, y, extra = {}) {
  const b = {
    id: s.nextBuildingId++, kind: 'R', type: 'R', name: 'Test Cottage', x, y, w: 1, h: 1,
    level: 1, variant: 0, residents: 4, jobs: 0, popCapacity: 10, jobCapacity: 0, capacity: 0,
    builtMonth: 0, construction: 0, abandoned: false, powered: true, watered: true,
    source: 'growth', output: 0, upkeep: 0, radius: 0, pollution: 0, ...extra,
  };
  tileAt(s, x, y).building = b.id;
  s.buildings.push(b);
  return b;
}

test('upgrade costs and eligibility are pure and sensible', () => {
  const house = { kind: 'R', type: 'R', w: 1, h: 1, level: 1, popCapacity: 10 };
  const block = { kind: 'R', type: 'R', w: 2, h: 2, level: 3, popCapacity: 40 };
  const coal = { kind: 'plant', source: 'coal', output: 600 };
  const park = { kind: 'park', radius: 4, type: 'service' };
  assert.equal(isUpgradable(house), true);
  assert.equal(isUpgradable(coal), true);
  assert.equal(isUpgradable(park), true);
  assert.equal(isUpgradable({ kind: 'landmark' }), false);
  assert.equal(upgradeCost(house), 450);
  assert.ok(upgradeCost(block) > upgradeCost(house) * 3);
  assert.equal(upgradeCost(coal), 2500);
  assert.equal(upgradeCost({ kind: 'landmark' }), 0);
  assert.match(upgradeEffectLabel(house), /resident/i);
  assert.match(upgradeEffectLabel(coal), /output/i);
  assert.equal(upgradeBlockReason({}, house), null);
  assert.equal(upgradeBlockReason({}, { ...house, upgraded: 1 }), 'already-upgraded');
  assert.equal(upgradeBlockReason({}, { ...house, abandoned: true }), 'abandoned');
  assert.equal(upgradeBlockReason({}, { ...house, construction: 2 }), 'under-construction');
});

test('upgrading a residence raises capacity, charges once and records undo', () => {
  const s = createCityState({ seed: 77, money: 5000 });
  const spot = drySpot(s, 1, 1);
  const b = addResidence(s, spot.x, spot.y);
  const before = s.money;
  const res = upgradeBuilding(s, b);
  assert.equal(res.ok, true);
  assert.equal(res.cost, 450);
  assert.equal(s.money, before - 450);
  assert.equal(b.upgraded, 1);
  assert.equal(b.popCapacity, 16);
  assert.equal(upgradeBlockReason(s, b), 'already-upgraded');
  assert.equal(upgradeBuilding(s, b).reason, 'already-upgraded');
  assert.equal(s.ledger.entries.at(-1).amount, -450);
  assert.match(s.ledger.entries.at(-1).label, /Upgrade/);
  // query card sees the change
  const info = inspectTile(s, spot.x, spot.y);
  assert.equal(info.building.upgraded, true);
  assert.equal(info.building.popCapacity, 16);
  // one-step undo puts the original building copy back
  assert.equal(undo(s), true);
  const restored = s.buildings.find(x => x.id === b.id);
  assert.equal(restored.upgraded, undefined);
  assert.equal(restored.popCapacity, 10);
  assert.equal(s.money, before);
});

test('upgrading a power plant raises output and the grid capacity recalculates', () => {
  const s = createCityState({ seed: 55, money: 50000 });
  const spec = PLANT_BY_ID.coal;
  const spot = drySpot(s, spec.w, spec.h);
  const placed = placeBuilding(s, { ...spec, type: 'plant', kind: 'plant' }, spot.x, spot.y);
  assert.equal(placed.ok, true);
  const b = placed.building;
  computePower(s);
  const capBefore = s.stats.powerCapacity;
  const outBefore = b.output;
  const up = upgradeBuilding(s, b);
  assert.equal(up.ok, true);
  assert.equal(up.cost, 2500);
  assert.equal(b.output, Math.round(outBefore * 1.5));
  assert.equal(b.pollution, Math.round(spec.pollution * 0.8));
  assert.equal(b.upkeep, Math.round(spec.upkeep * 1.25));
  computePower(s);
  assert.equal(s.stats.powerCapacity, Math.round(outBefore * 1.5));
  assert.ok(s.stats.powerCapacity > capBefore);
});

test('upgrading a service widens its radius and raises upkeep', () => {
  const s = createCityState({ seed: 91, money: 8000 });
  const spec = SERVICE_BY_ID.park;
  const spot = drySpot(s, spec.w, spec.h);
  const placed = placeBuilding(s, { ...spec, kind: 'park', type: 'service' }, spot.x, spot.y);
  const b = placed.building;
  assert.equal(b.radius, 4);
  const up = upgradeBuilding(s, b);
  assert.equal(up.ok, true);
  assert.equal(b.upgraded, 1);
  assert.equal(b.radius, Math.round(4 * 1.35) + 1);
  assert.equal(b.upkeep, Math.round(spec.upkeep * 1.35));
});

test('upgrades are blocked when abandoned, under construction or unaffordable', () => {
  const s = createCityState({ seed: 12, money: 100 });
  const spot = drySpot(s, 1, 1);
  const b = addResidence(s, spot.x, spot.y);
  assert.equal(upgradeBuilding(s, b).reason, 'no-money');
  assert.equal(b.upgraded, undefined);
  b.construction = 2;
  assert.equal(upgradeBuilding(s, b).reason, 'under-construction');
  b.construction = 0; b.abandoned = true; s.money = 5000;
  assert.equal(upgradeBuilding(s, b).reason, 'abandoned');
  assert.equal(s.money, 5000);
});

test('upgraded buildings request the gilded render asset first', () => {
  const b = { kind: 'R', type: 'R', level: 1, w: 1, h: 1 };
  assert.deepEqual(renderedBuildingIds(b), ['building-house']);
  assert.deepEqual(renderedBuildingIds({ ...b, upgraded: 1 }), ['building-house-upgraded', 'building-house']);
  assert.deepEqual(renderedBuildingIds({ kind: 'plant', source: 'coal', upgraded: 1 }), ['building-coal-plant-upgraded', 'building-coal-plant']);
  assert.deepEqual(renderedBuildingIds({ kind: 'weird' }), []);
});
