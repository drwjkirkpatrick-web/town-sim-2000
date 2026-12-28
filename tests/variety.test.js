import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_VARIETIES, TREE_VARIETIES, MAJOR_BUILDING_FAMILIES } from '../src/core/variety.js';
import { styleFor, varietyTable } from '../src/render/variety.js';
import { TREE_SPECIES } from '../src/render/sprites.js';
import { chooseSpritePlan } from '../src/render/buildingSprites.js';
import fs from 'node:fs';

test('24 tree species with unique names, shapes and leaf palettes', () => {
  assert.equal(TREE_VARIETIES, 24);
  assert.equal(TREE_SPECIES.length, 24);
  assert.equal(new Set(TREE_SPECIES.map(s => s.name)).size, 24);
  assert.equal(new Set(TREE_SPECIES.map(s => s.leaf.join(','))).size, 24);
  const kinds = new Set(TREE_SPECIES.map(s => s.kind));
  for (const k of ['round', 'conifer', 'columnar', 'birch', 'willow', 'bush', 'dead']) assert.ok(kinds.has(k), `missing species shape ${k}`);
  assert.ok(TREE_SPECIES.some(s => s.berries));
  assert.ok(TREE_SPECIES.some(s => s.blossom));
  assert.ok(TREE_SPECIES.some(s => s.flowers));
  assert.ok(TREE_SPECIES.some(s => /autumn|golden|scarlet/i.test(s.name)), 'autumn foliage included');
});

test('24 distinct building style signatures for every major zone family', () => {
  assert.equal(BUILDING_VARIETIES, 24);
  assert.equal(MAJOR_BUILDING_FAMILIES.length, 9);
  for (const fam of MAJOR_BUILDING_FAMILIES) {
    const table = varietyTable(fam);
    assert.equal(table.length, 24, fam);
    assert.equal(new Set(table.map(s => s.signature)).size, 24, `${fam} signatures not unique`);
    assert.equal(new Set(table.map(s => `${s.left}|${s.roof}`)).size, 24, `${fam} palettes not unique`);
    assert.ok(new Set(table.map(s => s.roofStyle)).size >= 3, `${fam} roof variety`);
    assert.ok(new Set(table.map(s => s.floors)).size >= 4, `${fam} floor variety`);
    assert.ok(table.some(s => s.hasTower) && table.some(s => !s.hasTower), `${fam} tower toggle`);
    assert.ok(table.some(s => s.win) && table.some(s => s.accent), `${fam} windows/accent`);
  }
  // Negative / large variants wrap deterministically.
  for (const fam of MAJOR_BUILDING_FAMILIES) assert.equal(styleFor(fam, -1).signature, styleFor(fam, 23).signature);
  assert.equal(styleFor('nonsense', 5).family, 'house');
});

test('growth rolls variants across the full 24-style range and all sprite families are reachable', () => {
  const src = fs.readFileSync(new URL('../src/core/growth.js', import.meta.url), 'utf8');
  assert.match(src, /BUILDING_VARIETIES/);
  assert.doesNotMatch(src, /\* 16\)/);
  const cases = [
    [{ kind: 'R', type: 'R', level: 1, w: 1, h: 1 }, 'house'],
    [{ kind: 'R', type: 'R', level: 2, w: 1, h: 1 }, 'apartment'],
    [{ kind: 'R', type: 'R', level: 2, w: 2, h: 2 }, 'apartment-block'],
    [{ kind: 'C', type: 'C', level: 1, w: 1, h: 1 }, 'shop'],
    [{ kind: 'C', type: 'C', level: 2, w: 1, h: 1 }, 'office'],
    [{ kind: 'C', type: 'C', level: 2, w: 2, h: 2 }, 'office-block'],
    [{ kind: 'I', type: 'I', level: 1, w: 1, h: 1 }, 'factory'],
    [{ kind: 'I', type: 'I', level: 2, w: 1, h: 1 }, 'factory-large'],
    [{ kind: 'I', type: 'I', level: 2, w: 2, h: 2 }, 'factory-complex'],
  ];
  const seen = new Set(cases.map(([b, fam]) => { const p = chooseSpritePlan(b); assert.equal(p.family, fam); return p.family; }));
  assert.deepEqual([...seen].sort(), [...MAJOR_BUILDING_FAMILIES].sort());
});
