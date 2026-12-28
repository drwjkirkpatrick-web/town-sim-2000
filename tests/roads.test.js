import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt, isWaterAt } from '../src/core/state.js';
import { roadMask, railMask, wireMask, pipeMask, countMaskBits } from '../src/core/networks.js';
import { lineCells, rectCells, planCells, previewCost, applyDrag } from '../src/core/placement.js';
import { COSTS } from '../src/core/catalog.js';
import { placeBuilding } from '../src/core/actions.js';

function fresh(over = {}) { return createCityState({ name: 'Roadton', seed: 2000, ...over }); }
function drySpot(s, w = 3, h = 3) {
  for (let y = 5; y < s.size - h - 5; y++) for (let x = 5; x < s.size - w - 5; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry spot');
}

test('lineCells lays an L path and rectCells fills a rectangle', () => {
  assert.deepEqual(lineCells({ x: 2, y: 3 }, { x: 5, y: 3 }), [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }]);
  assert.deepEqual(lineCells({ x: 2, y: 3 }, { x: 2, y: 1 }), [{ x: 2, y: 3 }, { x: 2, y: 2 }, { x: 2, y: 1 }]);
  const l = lineCells({ x: 2, y: 3 }, { x: 4, y: 5 });
  assert.deepEqual(l, [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 4, y: 4 }, { x: 4, y: 5 }]);
  assert.equal(new Set(l.map(c => `${c.x},${c.y}`)).size, l.length);
  assert.equal(rectCells({ x: 4, y: 5 }, { x: 2, y: 3 }).length, 9);
  assert.equal(planCells('road', { x: 1, y: 1 }, { x: 3, y: 2 }).length, 4);
  assert.equal(planCells('zone-r', { x: 1, y: 1 }, { x: 3, y: 2 }).length, 6);
});

test('road masks cover all 16 connection layouts', () => {
  const s = fresh();
  const c = drySpot(s, 3, 3);
  const cx = c.x + 1, cy = c.y + 1;
  for (let mask = 0; mask < 16; mask++) {
    for (let yy = cy - 1; yy <= cy + 1; yy++) for (let xx = cx - 1; xx <= cx + 1; xx++) tileAt(s, xx, yy).road = false;
    tileAt(s, cx, cy).road = true;
    if (mask & 1) tileAt(s, cx, cy - 1).road = true;
    if (mask & 2) tileAt(s, cx + 1, cy).road = true;
    if (mask & 4) tileAt(s, cx, cy + 1).road = true;
    if (mask & 8) tileAt(s, cx - 1, cy).road = true;
    assert.equal(roadMask(s, cx, cy), mask, `mask ${mask}`);
  }
  // isolated tile has zero connections; a straight pair connects both ends
  assert.equal(countMaskBits(0), 0);
  assert.equal(countMaskBits(15), 4);
  // all network mask helpers read their own layer
  tileAt(s, cx, cy).rail = true;
  tileAt(s, cx, cy + 1).rail = true;
  assert.equal(railMask(s, cx, cy), 4);
  assert.equal(railMask(s, cx, cy + 1), 1);
  tileAt(s, cx, cy).wire = true;
  tileAt(s, cx + 1, cy).wire = true;
  assert.equal(wireMask(s, cx + 1, cy), 8);
  tileAt(s, cx, cy).pipe = true;
  tileAt(s, cx - 1, cy).pipe = true;
  assert.equal(pipeMask(s, cx - 1, cy), 2);
});

test('road drag charges land and bridge prices and previews the same total', () => {
  const s = fresh();
  const c = drySpot(s, 3, 2);
  const cells = planCells('road', { x: c.x, y: c.y }, { x: c.x + 2, y: c.y });
  assert.equal(previewCost(s, 'road', cells), 3 * COSTS.road);
  const before = s.money;
  const res = applyDrag(s, 'road', { x: c.x, y: c.y }, { x: c.x + 2, y: c.y });
  assert.equal(res.placed, 3); assert.equal(res.cost, 3 * COSTS.road);
  assert.equal(s.money, before - 3 * COSTS.road);
  for (const cell of cells) assert.equal(tileAt(s, cell.x, cell.y).road, true);
  // bridge across water
  const s2 = fresh();
  let w = null;
  for (let y = 0; y < s2.size && !w; y++) for (let x = 0; x < s2.size; x++) if (isWaterAt(s2, x, y)) { w = { x, y }; break; }
  const cells2 = [{ x: w.x, y: w.y }];
  assert.equal(previewCost(s2, 'road', cells2), COSTS.road + COSTS.roadBridge);
  const br = applyDrag(s2, 'road', w, w);
  assert.equal(br.placed, 1);
  assert.equal(tileAt(s2, w.x, w.y).bridge, true);
  assert.equal(tileAt(s2, w.x, w.y).road, true);
  assert.equal(s2.money, 10000 - (COSTS.road + COSTS.roadBridge));
});

test('road drag skips occupied tiles, auto-connects neighbours and stops when broke', () => {
  const s = fresh();
  const c = drySpot(s, 4, 2);
  placeBuilding(s, { kind: 'park', name: 'Park', w: 1, h: 1, cost: 0 }, c.x + 1, c.y);
  const res = applyDrag(s, 'road', { x: c.x, y: c.y }, { x: c.x + 2, y: c.y });
  assert.equal(res.placed, 2);
  assert.ok(res.reasons.occupied >= 1);
  assert.equal(tileAt(s, c.x + 1, c.y).road, false);
  // Because the park breaks the line, the first tile is isolated: mask 0
  assert.equal(roadMask(s, c.x, c.y), 0);
  assert.equal(roadMask(s, c.x + 2, c.y), 0);
  // connect them around the block
  applyDrag(s, 'road', { x: c.x, y: c.y + 1 }, { x: c.x + 2, y: c.y + 1 });
  applyDrag(s, 'road', { x: c.x, y: c.y + 1 }, { x: c.x, y: c.y });
  assert.ok(roadMask(s, c.x, c.y) & 4);
  const poor = fresh({ money: 15 });
  const c2 = drySpot(poor, 4, 1);
  const res2 = applyDrag(poor, 'road', { x: c2.x, y: c2.y }, { x: c2.x + 3, y: c2.y });
  assert.equal(res2.placed, 1);
  assert.equal(res2.stopped, true);
  assert.equal(tileAt(poor, c2.x + 1, c2.y).road, false);
});
