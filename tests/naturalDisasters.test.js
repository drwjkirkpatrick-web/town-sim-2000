import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx } from '../src/core/state.js';
import { placeBuilding } from '../src/core/actions.js';
import { triggerTornado, triggerEarthquake, triggerFlood, triggerMeteor, triggerRandomHazard } from '../src/core/disasters.js';

function fresh(over = {}) { return createCityState({ name: 'Stormton', seed: 2000, ...over }); }
function dryArea(s, w = 6, h = 6) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}
function rowHouses(s, x, y, n = 6) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = placeBuilding(s, { kind: 'R', type: 'R', name: `House ${i}`, w: 1, h: 1, cost: 0, popCapacity: 6, residents: 6 }, x + i, y);
    if (r.ok) out.push(r.building);
  }
  return out;
}
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('tornado follows a deterministic path and damages buildings on it', () => {
  const s = fresh();
  const a = dryArea(s, 8, 4);
  rowHouses(s, a.x, a.y + 1, 6);
  const rng = seq(0.1, 0.2, 0.3, 0.4);
  const res = triggerTornado(s, rng, { x: a.x, y: a.y + 1, length: 6 });
  assert.equal(res.path.length, 6);
  assert.ok(res.destroyed + res.damaged >= 1, JSON.stringify(res));
  assert.ok(s.tornadoFx && s.tornadoFx.monthsLeft === 1);
  assert.equal(s.lastDisaster.type, 'tornado');
  // deterministic under identical seed/args
  const s2 = fresh();
  const a2 = dryArea(s2, 8, 4);
  rowHouses(s2, a2.x, a2.y + 1, 6);
  const res2 = triggerTornado(s2, seq(0.1, 0.2, 0.3, 0.4), { x: a2.x, y: a2.y + 1, length: 6 });
  assert.deepEqual(res2.path, res.path);
  assert.equal(res2.destroyed, res.destroyed);
});

test('earthquake damages a fraction of buildings; meteor vaporizes its radius', () => {
  const s = fresh();
  const a = dryArea(s, 8, 8);
  for (let i = 0; i < 8; i++) rowHouses(s, a.x + i % 4 * 2, a.y + Math.floor(i / 4) * 3, 1);
  const total = s.buildings.length;
  const eq = triggerEarthquake(s, seq(0.01, 0.01), { magnitude: 8 });
  assert.ok(eq.destroyed + eq.damaged >= 1, JSON.stringify(eq));
  assert.ok(eq.destroyed + eq.damaged <= total);
  const s2 = fresh();
  const b = dryArea(s2, 6, 6);
  rowHouses(s2, b.x, b.y, 3);
  const m = triggerMeteor(s2, seq(0.01, 0.02), { x: b.x, y: b.y, radius: 1 });
  assert.ok(m.destroyed + m.damaged >= 1);
  assert.equal(s2.lastDisaster.type, 'meteor');
});

test('flood hits low shoreline tiles and logs its extent', () => {
  const s = fresh();
  const f = triggerFlood(s, seq(0.01, 0.01, 0.01));
  assert.ok(f.floodedTiles > 0, JSON.stringify(f));
  assert.equal(s.lastDisaster.type, 'flood');
  assert.ok(s.events.some(e => e.type === 'flood'));
});

test('No Disasters blocks random hazards but not manual triggers', () => {
  const s = fresh();
  const a = dryArea(s, 4, 3);
  rowHouses(s, a.x, a.y, 2);
  s.flags.noDisasters = true;
  assert.equal(triggerRandomHazard(s, () => 0), null);
  s.flags.noDisasters = false;
  const res = triggerRandomHazard(s, seq(0.0, 0.0, 0.1, 0.1), 0.5);
  assert.ok(res);
  assert.equal(res.type, 'fire');
  // manual still works with flag on
  s.flags.noDisasters = true;
  const t = triggerTornado(s, seq(0.2, 0.3), { x: a.x, y: a.y, length: 2 });
  assert.equal(t.path.length, 2);
});
