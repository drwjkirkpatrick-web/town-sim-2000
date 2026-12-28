import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { setZone, placeRoad, placeBuilding, placeWire } from '../src/core/actions.js';
import { updateTutorial, markTutorial, progress, TUTORIAL_STEPS, ensureTutorial } from '../src/core/tutorial.js';
import { PLANT_BY_ID, ZONE } from '../src/core/catalog.js';

function fresh() { return createCityState({ name: 'Learnton', seed: 2000 }); }
function dryArea(s, w = 5, h = 4) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = yy * s.size + xx; if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}

test('handbook steps tick from real game actions', () => {
  const s = fresh();
  assert.equal(TUTORIAL_STEPS.length, 8);
  assert.equal(progress(s).done, 0);
  const a = dryArea(s);
  setZone(s, a.x, a.y, ZONE.R, false);
  placeRoad(s, a.x + 1, a.y);
  const wind = PLANT_BY_ID.wind;
  placeBuilding(s, { ...wind, kind: 'plant', type: 'plant', source: 'wind', zone: null }, a.x, a.y + 2);
  placeWire(s, a.x + 2, a.y + 2); // adjacent to wind farm
  s.stats.powerCapacity = 90;
  s.stats.waterCapacity = 160;
  s.newspaper.issues.push({ id: 1 });
  updateTutorial(s);
  const p = progress(s);
  for (const id of ['zone', 'road', 'plant', 'wire', 'water', 'paper']) assert.ok(ensureTutorial(s).done.includes(id), id);
  assert.ok(p.done >= 6);
  // growth and budget flags
  s.buildings.push({ id: 99, kind: 'R', type: 'R', source: 'growth', abandoned: false, construction: 0 });
  markTutorial(s, 'budget');
  updateTutorial(s);
  assert.equal(progress(s).complete, true);
  assert.equal(progress(s).pct, 100);
});

test('markTutorial is idempotent and persists in state', () => {
  const s = fresh();
  markTutorial(s, 'budget'); markTutorial(s, 'budget');
  assert.deepEqual(ensureTutorial(s).done, ['budget']);
  assert.ok(JSON.stringify(s).includes('"budget"'));
});
