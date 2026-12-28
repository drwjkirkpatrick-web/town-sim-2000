import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx } from '../src/core/state.js';
import { placeBuilding } from '../src/core/actions.js';
import { igniteBuilding, igniteRandomBuilding, dispatchEmergency, spreadFires, rollFireIgnition } from '../src/core/disasters.js';
import { computeFields } from '../src/core/fields.js';
import { SERVICE_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Sparkton', seed: 2000, ...over }); }
function dryArea(s, w = 6, h = 6) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}
const svc = id => { const sp = SERVICE_BY_ID[id]; return { ...sp, kind: sp.kind, type: 'service', name: sp.name, source: sp.id, zone: sp.zone }; };
function house(s, x, y, name = 'Test House') {
  return placeBuilding(s, { kind: 'R', type: 'R', name, w: 1, h: 1, cost: 0, level: 1, popCapacity: 6, residents: 6 }, x, y).building;
}

test('igniting a building creates a fire record and event', () => {
  const s = fresh();
  const a = dryArea(s);
  const b = house(s, a.x, a.y);
  const f = igniteBuilding(s, b);
  assert.equal(f.buildingId, b.id);
  assert.equal(f.burn, 3);
  assert.equal(s.fires.length, 1);
  assert.ok(s.events.some(e => e.type === 'fire'));
  // igniting again does not duplicate
  igniteBuilding(s, b);
  assert.equal(s.fires.length, 1);
  const hit = igniteRandomBuilding(s, () => 0);
  assert.equal(hit.building.id, b.id);
});

test('unattended fire burns a building down after three months', () => {
  const s = fresh();
  const a = dryArea(s);
  const b = house(s, a.x, a.y);
  igniteBuilding(s, b, { months: 3 });
  computeFields(s);
  const rng = () => 0; // never extinguish
  let total = { burned: 0 };
  for (let m = 0; m < 3; m++) {
    const res = spreadFires(s, { rng });
    total.burned += res.burned;
  }
  assert.equal(total.burned >= 1 || s.buildings.length === 0, true);
  assert.equal(s.buildings.some(x => x.name === 'Test House'), false);
  assert.equal(s.fires.length, 0);
});

test('fire coverage and dispatch suppress and extinguish fires faster', () => {
  const s = fresh({ money: 30000 });
  const a = dryArea(s, 8, 8);
  placeBuilding(s, svc('fire'), a.x, a.y);
  const b = house(s, a.x + 3, a.y + 3);
  computeFields(s);
  assert.ok(s._fields.fire[idx(s, b.x, b.y)] > 0);
  igniteBuilding(s, b, { months: 3 });
  const d = dispatchEmergency(s);
  assert.equal(d.ok, true);
  assert.equal(s.fires[0].burn, 2);
  assert.equal(s.fires[0].suppressed, true);
  // With coverage + suppression a middling roll should extinguish it.
  const res = spreadFires(s, { rng: () => 0.3 });
  assert.equal(res.extinguished, 1);
  assert.equal(s.fires.length, 0);
  assert.equal(s.buildings.some(x => x.id === b.id), true);
  // Dispatching with no fire fails politely
  assert.equal(dispatchEmergency(s).ok, false);
});

test('monthly ignition roll respects chance and no-building case', () => {
  const s = fresh();
  assert.equal(rollFireIgnition(s, () => 0, 0.5), null);
  const a = dryArea(s);
  house(s, a.x, a.y);
  assert.equal(rollFireIgnition(s, () => 0.9, 0.1), null);
  const f = rollFireIgnition(s, () => 0.0, 0.1);
  assert.ok(f);
  assert.equal(s.fires.length, 1);
});
