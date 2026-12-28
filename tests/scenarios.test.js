import test from 'node:test';
import assert from 'node:assert/strict';
import { setupScenario, evaluateScenario, scenarioGoalText, SCENARIOS } from '../src/core/scenarios.js';

test('scenario setup is deterministic and prebuilds valid towns', () => {
  const free = setupScenario('freeplay', { name: 'Freeville', seed: 2000 });
  assert.equal(free.scenarioId, 'freeplay');
  const a = setupScenario('harbor', { name: '', seed: 2000 });
  const b = setupScenario('harbor', { name: '', seed: 2000 });
  assert.equal(a.scenarioId, 'harbor');
  assert.equal(a.seed, 2001);
  assert.ok(a.buildings.length >= 6);
  assert.ok(a.tiles.some(t => t.road));
  assert.ok(a.buildings.some(x => x.abandoned));
  assert.deepEqual(a.terrain.height, b.terrain.height);
  assert.equal(a.money, 8000);
  const m = setupScenario('millennium', { name: '', seed: 2000 });
  assert.equal(m.scenarioId, 'millennium'); assert.equal(m.seed, 2002);
  assert.ok(m.buildings.length >= 4);
  assert.equal(SCENARIOS.length, 3);
});

test('goal evaluation tracks population, approval and treasury', () => {
  const h = setupScenario('harbor', { name: '', seed: 2000 });
  h.stats.population = 100; h.stats.approval = 50;
  let ev = evaluateScenario(h);
  assert.equal(ev.id, 'harbor'); assert.equal(ev.completed, false);
  assert.equal(ev.goals.length, 2);
  assert.ok(ev.progress > 0 && ev.progress < 1);
  assert.ok(scenarioGoalText(h).includes('Population'));
  h.stats.population = 2500; h.stats.approval = 60;
  ev = evaluateScenario(h);
  assert.equal(ev.completed, true);
  assert.equal(scenarioGoalText(h), '✓ COMPLETE');
  const m = setupScenario('millennium', { name: '', seed: 2000 });
  m.stats.population = 5000; m.money = -10;
  assert.equal(evaluateScenario(m).completed, false);
  m.money = 500;
  assert.equal(evaluateScenario(m).completed, true);
  const f = setupScenario('freeplay', { seed: 2000 });
  assert.equal(evaluateScenario(f).completed, false);
  assert.equal(scenarioGoalText(f), '');
});
