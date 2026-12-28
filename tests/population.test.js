import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { updatePopulation, computePopulationSnapshot, populationLabel } from '../src/core/population.js';

function fresh(over = {}) { return createCityState({ name: 'Peopleton', seed: 2000, ...over }); }
function building(over) {
  return { id: 1, kind: 'R', type: 'R', x: 10, y: 10, w: 1, h: 1, level: 1, residents: 0, jobs: 0, popCapacity: 0, jobCapacity: 0, construction: 0, abandoned: false, source: 'growth', ...over };
}

test('population snapshot aggregates residents and jobs and ignores abandoned', () => {
  const s = fresh();
  s.buildings = [
    building({ id: 1, type: 'R', kind: 'R', residents: 8, popCapacity: 8 }),
    building({ id: 2, type: 'R', kind: 'R', residents: 20, popCapacity: 30 }),
    building({ id: 3, type: 'C', kind: 'C', jobs: 9, jobCapacity: 12 }),
    building({ id: 4, type: 'I', kind: 'I', jobs: 15, jobCapacity: 20 }),
    building({ id: 5, type: 'R', kind: 'R', residents: 50, popCapacity: 50, abandoned: true }),
  ];
  const snap = computePopulationSnapshot(s);
  assert.equal(snap.population, 28);
  assert.equal(snap.jobsC, 9); assert.equal(snap.jobsI, 15); assert.equal(snap.jobs, 24);
  assert.equal(snap.housingCapacity, 38);
  assert.equal(snap.workforce, Math.round(28 * 0.62));
  assert.equal(snap.unemployment, 0);
  assert.equal(s.stats.population, 28);
  assert.equal(populationLabel(12000), 'Large Town');
  assert.equal(populationLabel(25000), 'City');
});

test('migration fills vacant homes when jobs and approval are strong', () => {
  const s = fresh();
  s.buildings = [
    building({ id: 1, type: 'R', kind: 'R', residents: 4, popCapacity: 24 }),
    building({ id: 2, type: 'C', kind: 'C', jobs: 30, jobCapacity: 30 }),
    building({ id: 3, type: 'I', kind: 'I', jobs: 20, jobCapacity: 20 }),
  ];
  s.stats.approval = 80;
  s.demand = { R: 70, C: 40, I: 30 };
  const res = updatePopulation(s);
  assert.ok(res.population > 4, `pop ${res.population}`);
  assert.ok(res.netMigration > 0);
  for (let i = 0; i < 6; i++) updatePopulation(s);
  assert.ok(s.buildings[0].residents > 15);
  assert.ok(s.buildings[0].residents <= 24);
});

test('high unemployment and low approval drive residents out', () => {
  const s = fresh();
  s.buildings = [
    building({ id: 1, type: 'R', kind: 'R', residents: 60, popCapacity: 60 }),
    building({ id: 2, type: 'C', kind: 'C', jobs: 2, jobCapacity: 20, construction: 0 }),
  ];
  s.stats.approval = 18;
  s.taxRates.R = 18;
  s.demand = { R: -20, C: -10, I: 5 };
  // jobs building is deliberately small; unemployment is high
  computePopulationSnapshot(s);
  assert.ok(s.stats.unemployment > 50);
  const res = updatePopulation(s, { rate: 1 });
  assert.ok(res.netMigration < 0, `migration ${res.netMigration}`);
  assert.ok(s.buildings[0].residents < 60);
  for (let i = 0; i < 5; i++) updatePopulation(s, { rate: 1 });
  assert.ok(s.buildings[0].residents < 30);
  assert.ok(s.stats.population >= 0);
});

test('jobs drift toward capacity when demand is healthy', () => {
  const s = fresh();
  s.buildings = [building({ id: 1, type: 'I', kind: 'I', jobs: 0, jobCapacity: 40 })];
  s.stats.approval = 70;
  s.demand = { R: 30, C: 30, I: 70 };
  for (let i = 0; i < 8; i++) updatePopulation(s);
  assert.ok(s.buildings[0].jobs > 20);
  assert.ok(s.buildings[0].jobs <= 40);
});
