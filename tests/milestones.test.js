import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, tileAt } from '../src/core/state.js';
import { checkMilestones, milestoneList, MILESTONES } from '../src/core/milestones.js';
import { encodeSave, decodeSave } from '../src/core/save.js';

test('milestones unlock once, place a landmark on a valid tile, and persist', () => {
  const s = createCityState({ name: 'Milestone', seed: 2000 });
  assert.equal(milestoneList(s).every(m => !m.unlocked), true);
  s.stats.population = 600;
  const first = checkMilestones(s);
  assert.equal(first.length, 1);
  assert.equal(first[0].id, 'fountain');
  assert.ok(first[0].x != null && first[0].y != null);
  assert.equal(tileAt(s, first[0].x, first[0].y).landmark, 'fountain');
  assert.equal(checkMilestones(s).length, 0);
  s.stats.population = 2500;
  const second = checkMilestones(s);
  assert.equal(second.length, 1); assert.equal(second[0].id, 'arch');
  assert.notDeepEqual([second[0].x, second[0].y], [first[0].x, first[0].y]);
  assert.ok(milestoneList(s).find(m => m.id === 'fountain').unlocked);
  assert.equal(milestoneList(s).find(m => m.id === 'monument').unlocked, false);
  s.stats.population = 15000;
  assert.equal(checkMilestones(s).length, 2);
  assert.equal(s.milestones.length, 4);
  const res = decodeSave(JSON.stringify(encodeSave(s)));
  assert.equal(res.ok, true);
  assert.equal(res.state.milestones.length, 4);
  assert.equal(tileAt(res.state, first[0].x, first[0].y).landmark, 'fountain');
  assert.equal(MILESTONES.length, 4);
});

test('landmark placement never overwrites buildings, roads or water', () => {
  const s = createCityState({ name: 'Dense', seed: 2000 });
  for (const t of s.tiles) { t.road = true; }
  s.stats.population = 600;
  const first = checkMilestones(s);
  assert.equal(first[0].x, null); // no free tile anywhere; milestone still recorded
  assert.equal(checkMilestones(s).length, 0);
});
