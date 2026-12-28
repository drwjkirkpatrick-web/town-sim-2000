import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt } from '../src/core/state.js';
import { ZONE, COSTS } from '../src/core/catalog.js';
import { planCells, previewCost, applyDrag } from '../src/core/placement.js';
import { placeBuilding, setZone, undo } from '../src/core/actions.js';

function fresh(over = {}) { return createCityState({ name: 'Zonetown', seed: 2000, ...over }); }
function dryRect(s, w, h) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry rect');
}

test('rectangle drag charges light and dense zone prices exactly', () => {
  const s = fresh();
  const a = dryRect(s, 3, 2);
  const cells = planCells('zone-r', a, { x: a.x + 2, y: a.y + 1 });
  assert.equal(cells.length, 6);
  assert.equal(previewCost(s, 'zone-r', cells, { dense: false }), 6 * COSTS.zoneLight);
  const before = s.money;
  const res = applyDrag(s, 'zone-r', a, { x: a.x + 2, y: a.y + 1 }, { dense: false });
  assert.equal(res.placed, 6); assert.equal(res.cost, 30);
  assert.equal(s.money, before - 30);
  for (const c of cells) {
    assert.equal(tileAt(s, c.x, c.y).zone, ZONE.R);
    assert.equal(tileAt(s, c.x, c.y).dense, false);
  }
  // Dense commercial rectangle
  const b = dryRect(s, 2, 2);
  const dense = applyDrag(s, 'zone-c', b, { x: b.x + 1, y: b.y + 1 }, { dense: true });
  assert.equal(dense.placed, 4); assert.equal(dense.cost, 4 * COSTS.zoneDense);
  assert.equal(tileAt(s, b.x + 1, b.y + 1).zone, ZONE.C);
  assert.equal(tileAt(s, b.x + 1, b.y + 1).dense, true);
});

test('re-zoning identical is free, changes cost, and de-zone is free', () => {
  const s = fresh();
  const a = dryRect(s, 2, 1);
  setZone(s, a.x, a.y, ZONE.I, false);
  const m = s.money;
  assert.equal(setZone(s, a.x, a.y, ZONE.I, false).cost, 0);
  assert.equal(s.money, m);
  const change = setZone(s, a.x, a.y, ZONE.I, true);
  assert.equal(change.cost, COSTS.zoneDense);
  assert.equal(s.money, m - COSTS.zoneDense);
  const dz = setZone(s, a.x, a.y, ZONE.NONE, false);
  assert.equal(dz.cost, 0);
  assert.equal(tileAt(s, a.x, a.y).zone, ZONE.NONE);
  // Drag over a mixed area only charges tiles that actually change.
  const s2 = fresh();
  const b = dryRect(s2, 3, 1);
  setZone(s2, b.x, b.y, ZONE.R, false);
  const before = s2.money;
  const res = applyDrag(s2, 'zone-r', b, { x: b.x + 2, y: b.y }, { dense: false });
  assert.equal(res.placed, 2);
  assert.equal(res.cost, 2 * COSTS.zoneLight);
  assert.equal(s2.money, before - 2 * COSTS.zoneLight);
});

test('occupied buildings block zoning, water is skipped, trees are cleared', () => {
  const s = fresh();
  const a = dryRect(s, 4, 1);
  placeBuilding(s, { kind: 'park', name: 'Park', w: 1, h: 1, cost: 0 }, a.x + 1, a.y);
  // make sure a tree exists on the last tile
  s.terrain.tree[idx(s, a.x + 3, a.y)] = 1;
  const res = applyDrag(s, 'zone-i', a, { x: a.x + 3, y: a.y }, { dense: false });
  assert.equal(res.placed, 3);
  assert.ok(res.reasons.occupied >= 1);
  assert.equal(tileAt(s, a.x + 1, a.y).zone, ZONE.NONE);
  assert.equal(tileAt(s, a.x, a.y).zone, ZONE.I);
  assert.equal(s.terrain.tree[idx(s, a.x + 3, a.y)], 0);
  // water skipped
  const s2 = fresh();
  let w = null;
  for (let y = 0; y < s2.size && !w; y++) for (let x = 0; x < s2.size; x++) if (s2.terrain.water[idx(s2, x, y)]) { w = { x, y }; break; }
  const r = setZone(s2, w.x, w.y, ZONE.R, false);
  assert.equal(r.reason, 'water');
  // dense zone cannot be overwritten by a building placement
  const c = dryRect(s2, 2, 2);
  setZone(s2, c.x, c.y, ZONE.R, true);
  const r2 = setZone(s2, c.x, c.y, ZONE.C, true);
  assert.equal(r2.cost, COSTS.zoneDense);
  assert.equal(tileAt(s2, c.x, c.y).zone, ZONE.C);
});

test('zoning undo restores the previous single-tile change', () => {
  const s = fresh();
  const a = dryRect(s, 2, 1);
  setZone(s, a.x, a.y, ZONE.R, false);
  const money = s.money;
  setZone(s, a.x + 1, a.y, ZONE.R, false);
  assert.equal(undo(s), true);
  assert.equal(tileAt(s, a.x + 1, a.y).zone, ZONE.NONE);
  assert.equal(s.money, money);
  assert.equal(tileAt(s, a.x, a.y).zone, ZONE.R);
});
