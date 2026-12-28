import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { placeRoad } from '../src/core/actions.js';
import { ambientCars, birdFlock, dayNightFactor, fractionalTileToScreen } from '../src/render/ambient.js';

function fresh() { return createCityState({ name: 'Breezy', seed: 2000 }); }
function dryArea(s, w = 5, h = 2) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = yy * s.size + xx; if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

test('ambient cars only appear on roads, are deterministic and bounded', () => {
  const s = fresh();
  assert.equal(ambientCars(s, 1.2).length, 0);
  const a = dryArea(s, 10, 2);
  for (let x = a.x; x < a.x + 10; x++) placeRoad(s, x, a.y);
  const c1 = ambientCars(s, 5.5);
  const c2 = ambientCars(s, 5.5);
  assert.ok(c1.length > 0 && c1.length <= 70);
  assert.deepEqual(c1, c2);
  assert.ok(c1.length <= 70);
  for (const c of c1) {
    assert.ok(Math.abs(c.fx - (a.x + 5)) <= 7 && Math.abs(c.fy - a.y) <= 2, JSON.stringify(c));
    assert.ok(c.color.startsWith('#'));
  }
});

test('birds, day/night factor and fractional projection behave', () => {
  const b = birdFlock(3);
  assert.equal(b.length, 6);
  assert.deepEqual(b, birdFlock(3));
  assert.ok(b[0].flap >= -1 && b[0].flap <= 1);
  for (let t = 0; t < 100; t += 9) { const f = dayNightFactor(t); assert.ok(f >= 0 && f <= 0.14); }
  assert.deepEqual(fractionalTileToScreen(2, 2, { size: 8, rot: 0 }), { x: 0, y: 64 });
  assert.deepEqual(fractionalTileToScreen(1, 0, { size: 8, rot: 1 }), fractionalTileToScreen(7, 1, { size: 8, rot: 0 }));
});
