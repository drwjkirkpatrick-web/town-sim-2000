import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, hashString, mulberry32, hash2d, shuffled } from '../src/core/rng.js';
import {
  TILE_W, TILE_H, ELEV_H, HALF_W, HALF_H,
  rotateGrid, invRotateGrid, tileToScreen, projectUV, screenToTile,
  pickTile, tilePolygon, footprintUV, footprintGeometry,
} from '../src/core/iso.js';

test('mulberry32 is deterministic and stays in [0,1)', () => {
  const a = mulberry32('millbrook');
  const b = mulberry32('millbrook');
  for (let i = 0; i < 200; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  assert.notEqual(mulberry32('other')(), mulberry32('millbrook')());
  assert.equal(hashString('abc'), hashString('abc'));
});

test('createRng helpers are deterministic and fork independently', () => {
  const r1 = createRng(2000);
  const r2 = createRng(2000);
  const seq1 = Array.from({ length: 10 }, () => r1.int(0, 99));
  const seq2 = Array.from({ length: 10 }, () => r2.int(0, 99));
  assert.deepEqual(seq1, seq2);
  const fork = createRng(2000).fork('roads');
  assert.notEqual(fork.next(), createRng(2000).next());
  assert.ok(hash2d(4, 7, 9) >= 0 && hash2d(4, 7, 9) < 1);
  assert.notEqual(hash2d(4, 7, 9), hash2d(5, 7, 9));
  assert.deepEqual(shuffled([1, 2, 3, 4], createRng(1)), shuffled([1, 2, 3, 4], createRng(1)));
});

test('iso projection matches 2:1 diamond geometry', () => {
  const size = 8;
  assert.deepEqual(tileToScreen(0, 0, { size }), { x: 0, y: 0 });
  assert.deepEqual(tileToScreen(1, 0, { size }), { x: HALF_W, y: HALF_H });
  assert.deepEqual(tileToScreen(0, 1, { size }), { x: -HALF_W, y: HALF_H });
  assert.deepEqual(tileToScreen(1, 1, { size }), { x: 0, y: TILE_H });
  assert.deepEqual(projectUV(3, 2, 4), { x: HALF_W, y: 5 * HALF_H - 4 * ELEV_H });
  assert.equal(TILE_W, 96);
  assert.equal(TILE_H, 48);
  assert.equal(ELEV_H, 12);
});

test('four rotations are bijections and round-trip every cell', () => {
  const size = 9;
  for (let rot = 0; rot < 4; rot++) {
    const seen = new Set();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [u, v] = rotateGrid(x, y, size, rot);
      const [bx, by] = invRotateGrid(u, v, size, rot);
      assert.deepEqual([bx, by], [x, y]);
      seen.add(`${u},${v}`);
    }
    assert.equal(seen.size, size * size);
  }
  assert.deepEqual(rotateGrid(0, 0, 5, 1), [4, 0]);
  assert.deepEqual(rotateGrid(0, 0, 5, 2), [4, 4]);
  assert.deepEqual(rotateGrid(0, 0, 5, 3), [0, 4]);
});

test('ground inverse round-trips tile centres for every rotation', () => {
  const size = 16;
  for (let rot = 0; rot < 4; rot++) {
    for (const [x, y] of [[0, 0], [3, 7], [12, 2], [15, 15], [8, 8]]) {
      const s = tileToScreen(x, y, { size, rot });
      const t = screenToTile(s.x, s.y, { size, rot });
      assert.deepEqual([t.x, t.y], [x, y], `rot ${rot} ${x},${y}`);
    }
  }
});

test('elevation-aware pickTile finds raised tile tops', () => {
  const size = 20;
  const heights = new Map([['5,5', 6], ['6,5', 2], ['4,6', 3]]);
  const elevationAt = (x, y) => heights.get(`${x},${y}`) || 0;
  for (let rot = 0; rot < 4; rot++) {
    const s = tileToScreen(5, 5, { size, rot, elevation: 6 });
    const hit = pickTile(s.x, s.y, { size, rot, elevationAt, radius: 6 });
    assert.ok(hit, `rot ${rot} hit`);
    assert.deepEqual([hit.x, hit.y], [5, 5], `rot ${rot}`);
    assert.equal(hit.elevation, 6);
  }
  assert.equal(pickTile(9999, 9999, { size, elevationAt }), null);
});

test('tile polygons and footprint geometry are coherent', () => {
  const size = 20;
  const poly = tilePolygon(2, 2, { size });
  assert.equal(poly.length, 4);
  assert.equal(poly[0].y, poly[2].y - TILE_H);
  const g1 = footprintGeometry(4, 4, 1, 1, { size, elevation: 2 });
  assert.equal(g1.polygon.length, 4);
  assert.deepEqual(g1.center, tileToScreen(4, 4, { size, elevation: 2 }));
  for (let rot = 0; rot < 4; rot++) {
    const g = footprintGeometry(3, 4, 2, 2, { size, rot });
    assert.equal(g.maxU - g.minU, 1);
    assert.equal(g.maxV - g.minV, 1);
    const fp = footprintUV(3, 4, 2, 2, size, rot);
    assert.deepEqual(fp, { minU: g.minU, maxU: g.maxU, minV: g.minV, maxV: g.maxV });
  }
});
