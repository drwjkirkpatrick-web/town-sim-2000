import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseSpritePlan, geom, spriteCacheStats, buildingSmokeEmitters } from '../src/render/buildingSprites.js';

test('sprite plan covers house, apartment, shop, office and factory tiers', () => {
  const cases = [
    [{ kind: 'R', type: 'R', level: 1, w: 1, h: 1 }, 'house', 'house'],
    [{ kind: 'R', type: 'R', level: 2, w: 1, h: 1 }, 'apartment', 'apartment'],
    [{ kind: 'R', type: 'R', level: 2, w: 2, h: 2 }, 'apartment-block', 'block'],
    [{ kind: 'C', type: 'C', level: 1, w: 1, h: 1 }, 'shop', 'shop'],
    [{ kind: 'C', type: 'C', level: 2, w: 1, h: 1 }, 'office', 'office'],
    [{ kind: 'C', type: 'C', level: 2, w: 2, h: 2 }, 'office-block', 'block'],
    [{ kind: 'I', type: 'I', level: 1, w: 1, h: 1 }, 'factory', 'factory'],
    [{ kind: 'I', type: 'I', level: 2, w: 1, h: 1 }, 'factory-large', 'factory'],
    [{ kind: 'plant', source: 'coal', w: 3, h: 3 }, 'plant', 'plant'],
    [{ kind: 'pump', w: 1, h: 1 }, 'pump', 'utility'],
    [{ kind: 'police', w: 2, h: 2 }, 'police', 'civic'],
  ];
  for (const [b, family, tier] of cases) {
    const p = chooseSpritePlan(b);
    assert.equal(p.family, family);
    assert.equal(p.tier, tier);
  }
  assert.equal(chooseSpritePlan({ kind: 'weird', type: 'x' }).tier, 'generic');
});

test('sprite geometry scales with footprint and cache stats start empty', () => {
  const g1 = geom(1, 1), g2 = geom(2, 2), g3 = geom(3, 3);
  assert.equal(g1.halfW, 48); assert.equal(g1.halfH, 24);
  assert.equal(g2.halfW, 96); assert.equal(g2.halfH, 48);
  assert.equal(g3.halfW, 144); assert.equal(g3.halfH, 72);
  assert.equal(g3.B.y, g3.halfH);
  assert.deepEqual(g1.T, { x: 0, y: -24 });
  assert.equal(typeof spriteCacheStats().size, 'number');
  assert.equal(buildingSmokeEmitters(null).length, 0);
});
