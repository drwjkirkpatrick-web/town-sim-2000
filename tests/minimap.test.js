import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, setDerived } from '../src/core/state.js';
import { minimapPixelToTile, minimapColor } from '../src/ui/minimap.js';
import { ZONE } from '../src/core/catalog.js';

test('minimap pixel converts to map tile within bounds', () => {
  assert.deepEqual(minimapPixelToTile(0, 0, 162, 112, 64), { x: 0, y: 0 });
  assert.deepEqual(minimapPixelToTile(161, 111, 162, 112, 64), { x: 63, y: 63 });
  assert.deepEqual(minimapPixelToTile(-5, 999, 162, 112, 64), { x: 0, y: 63 });
  assert.deepEqual(minimapPixelToTile(81, 56, 162, 112, 64), { x: 32, y: 32 });
});

test('minimap colors reflect terrain, zones and utility layers', () => {
  const s = createCityState({ name: 'Mapville', seed: 2000 });
  let water = null, land = null;
  for (let y = 0; y < s.size && (!water || !land); y++) for (let x = 0; x < s.size; x++) {
    const i = y * s.size + x;
    if (!water && s.terrain.water[i]) water = { x, y };
    if (!land && !s.terrain.water[i] && !s.terrain.beach[i]) land = { x, y };
  }
  assert.equal(minimapColor(s, water.x, water.y, 'zones'), '#1c4fc9');
  const t = s.tiles[land.y * s.size + land.x];
  t.zone = ZONE.R;
  assert.equal(minimapColor(s, land.x, land.y, 'zones'), '#3a9b48');
  t.road = true;
  assert.equal(minimapColor(s, land.x, land.y, 'zones'), '#c9c6b6');
  const n = s.size * s.size;
  setDerived(s, '_power', { tileGrid: new Uint8Array(n).fill(0), active: new Uint8Array(n), shortage: false });
  assert.equal(minimapColor(s, land.x, land.y, 'power'), '#b84235');
  s._power.tileGrid[land.y * s.size + land.x] = 1;
  assert.equal(minimapColor(s, land.x, land.y, 'power'), '#4fcf6a');
  setDerived(s, '_water', { tileGrid: new Uint8Array(n).fill(1), active: new Uint8Array(n), shortage: false });
  assert.equal(minimapColor(s, land.x, land.y, 'water'), '#72c8ff');
});
