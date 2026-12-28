import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { recordHistory, seriesFor, valueBounds, HISTORY_LIMIT, GRAPH_TABS } from '../src/core/history.js';

test('recordHistory captures snapshots and caps at 120 samples', () => {
  const s = createCityState({ name: 'Graphville', seed: 2000 });
  s.stats = { population: 100, approval: 66, unemployment: 5.5, landValue: 55 };
  s.money = 5000; s.demand = { R: 30, C: 20, I: 10 };
  recordHistory(s);
  assert.equal(s.history.length, 1);
  assert.equal(s.history[0].population, 100);
  assert.equal(s.history[0].funds, 5000);
  assert.equal(s.history[0].demand.R, 30);
  // same month replaces, new month appends
  s.stats.population = 120; recordHistory(s);
  assert.equal(s.history.length, 1); assert.equal(s.history[0].population, 120);
  for (let m = 1; m <= 150; m++) { s.monthIndex = m; recordHistory(s); }
  assert.equal(s.history.length, HISTORY_LIMIT);
  assert.equal(s.history.at(-1).monthIndex, 150);
  assert.equal(s.history[0].monthIndex, 31);
});

test('seriesFor and valueBounds support all graph tabs', () => {
  const s = createCityState({ name: 'Graphville', seed: 2000 });
  s.stats = { population: 10, approval: 50, unemployment: 2, landValue: 50 };
  for (let m = 0; m < 6; m++) { s.monthIndex = m; s.stats.population = 10 + m * 5; s.money = 1000 - m * 100; recordHistory(s); }
  assert.equal(GRAPH_TABS.length, 5);
  const pop = seriesFor(s.history, 'population');
  assert.equal(pop.length, 6); assert.equal(pop.at(-1).value, 35);
  const bounds = valueBounds(pop.map(p => p.value), { zeroBase: true });
  assert.ok(bounds.min <= 10 && bounds.max >= 35);
  assert.ok(seriesFor(s.history, 'funds').at(-1).value === 500);
  assert.ok(seriesFor(s.history, 'rci').length === 6);
  assert.deepEqual(valueBounds([]), { min: 0, max: 1 });
  assert.ok(GRAPH_TABS.some(t => t.id === 'rci' && t.multi.length === 3));
});
