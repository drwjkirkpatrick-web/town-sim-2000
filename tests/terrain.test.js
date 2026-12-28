import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTerrain, isBuildable, isWater, isBeach, isTree, heightAt, terrainIndex } from '../src/core/terrain.js';

test('terrain generation is deterministic and seed-sensitive', () => {
  const a = generateTerrain(12345);
  const b = generateTerrain(12345);
  const c = generateTerrain(12346);
  assert.deepEqual(a.height, b.height);
  assert.deepEqual(a.water, b.water);
  assert.deepEqual(a.tree, b.tree);
  assert.notDeepEqual(a.height, c.height);
  assert.equal(a.size, 64);
});

test('terrain invariants hold across many seeds', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const t = generateTerrain(seed * 777);
    const n = t.size * t.size;
    assert.equal(t.height.length, n);
    assert.ok(t.meta.waterTiles > 0, `seed ${seed} has water`);
    assert.ok(t.meta.waterTiles < n * 0.45, `seed ${seed} mostly land (${t.meta.waterTiles})`);
    assert.ok(t.meta.flatTiles > 300, `seed ${seed} buildable flat land (${t.meta.flatTiles})`);
    assert.ok(t.meta.treeTiles > 30, `seed ${seed} has trees (${t.meta.treeTiles})`);
    assert.ok(t.meta.maxHeight >= 3, `seed ${seed} has hills (${t.meta.maxHeight})`);
    for (let i = 0; i < n; i++) {
      assert.ok(t.height[i] >= 0 && t.height[i] <= 7);
      if (t.water[i]) {
        assert.equal(t.height[i], 0);
        assert.equal(t.tree[i], 0);
        assert.equal(t.beach[i], 0);
      }
    }
  }
});

test('founding basin is land, low and roomy', () => {
  const t = generateTerrain(2000);
  const { x: cx, y: cy } = t.center;
  assert.equal(isWater(t, cx, cy), false);
  assert.ok(heightAt(t, cx, cy) <= 1);
  let buildable = 0;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    if (isBuildable(t, cx + dx, cy + dy) && heightAt(t, cx + dx, cy + dy) <= 1) buildable++;
  }
  assert.ok(buildable >= 70, `central 9x9 buildable: ${buildable}`);
  assert.equal(isBuildable(t, -1, 0), false);
  assert.equal(heightAt(t, 999, 0), -Infinity);
});

test('beaches touch water and trees stay on land', () => {
  const t = generateTerrain(2000);
  let beachTiles = 0, treeTiles = 0;
  for (let y = 0; y < t.size; y++) for (let x = 0; x < t.size; x++) {
    const i = terrainIndex(t, x, y);
    if (t.beach[i]) {
      beachTiles++;
      assert.equal(t.water[i], 0);
      assert.equal(t.tree[i], 0);
      let touches = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWater(t, x + dx, y + dy)) touches = true;
      assert.ok(touches, `beach at ${x},${y} touches water`);
    }
    if (t.tree[i]) { treeTiles++; assert.equal(t.water[i], 0); assert.equal(t.beach[i], 0); }
    if (isBeach(t, x, y)) assert.equal(t.beach[i], 1);
    if (isTree(t, x, y)) assert.equal(t.tree[i], 1);
  }
  assert.ok(beachTiles > 5, 'beaches exist');
  assert.ok(treeTiles > 80, 'trees exist');
});
