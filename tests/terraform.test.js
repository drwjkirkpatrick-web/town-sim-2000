import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt } from '../src/core/state.js';
import { applyDrag, previewCost, planCells } from '../src/core/placement.js';
import { placeBuilding, placeRoad } from '../src/core/actions.js';
import { COSTS, PLANT_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Terraformia', seed: 2000, ...over }); }
function dryRect(s, w, h, startX = 6, startY = 6) {
  for (let y = startY; y < s.size - h - 6; y++) for (let x = startX; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry rect');
}

test('terraform rectangle drags change height within limits and charge correctly', () => {
  const s = fresh({ money: 5000 });
  const a = dryRect(s, 2, 2);
  const cells = planCells('raise', a, { x: a.x + 1, y: a.y + 1 });
  assert.equal(cells.length, 4);
  const before = s.money;
  const h0 = s.terrain.height[idx(s, a.x, a.y)];
  const preview = previewCost(s, 'raise', cells);
  assert.ok(preview <= 4 * COSTS.raise);
  const res = applyDrag(s, 'raise', a, { x: a.x + 1, y: a.y + 1 });
  assert.ok(res.placed >= 1);
  assert.equal(res.cost, res.placed * COSTS.raise);
  assert.equal(s.money, before - res.cost);
  assert.ok(s.terrain.height[idx(s, a.x, a.y)] >= h0);
  // lower one tile returns it
  const r2 = applyDrag(s, 'lower', a, a);
  assert.equal(r2.placed, 1); assert.equal(r2.cost, COSTS.lower);
});

test('forest and water tools respect occupancy and create terrain features', () => {
  const s = fresh({ money: 5000 });
  const a = dryRect(s, 4, 2);
  placeRoad(s, a.x + 1, a.y);
  const res = applyDrag(s, 'tree', a, { x: a.x + 2, y: a.y });
  assert.ok(res.reasons.paved >= 1);
  assert.ok(res.placed >= 2);
  let trees = 0; for (const v of s.terrain.tree) if (v) trees++;
  assert.ok(trees >= 2);
  // find flat empty tile for water
  let flat = null;
  for (let y = 10; y < s.size - 2 && !flat; y++) for (let x = 10; x < s.size - 2; x++) {
    const i = idx(s, x, y); const t = tileAt(s, x, y);
    if (!s.terrain.water[i] && !s.terrain.beach[i] && s.terrain.height[i] === 0 && !t.zone && !t.road && !t.rail && !t.wire && !t.pipe && t.building == null) { flat = { x, y }; break; }
  }
  assert.ok(flat);
  const w = applyDrag(s, 'water-tool', flat, flat);
  assert.equal(w.placed, 1); assert.equal(w.cost, COSTS.water);
  assert.equal(s.terrain.water[idx(s, flat.x, flat.y)], 1);
  // occupied tiles reject terraforming
  const coal = PLANT_BY_ID.wind;
  const b = dryRect(s, 4, 4, 30, 30);
  assert.equal(placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: 'wind', zone: null }, b.x, b.y).ok, true);
  const blocked = applyDrag(s, 'raise', b, b);
  assert.equal(blocked.placed, 0);
  assert.ok(blocked.reasons.occupied >= 1);
});
