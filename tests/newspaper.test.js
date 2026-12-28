import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState } from '../src/core/state.js';
import { generateIssue, publishIssue, publishExtra, ensureIssue, latestIssue, MASTHEAD } from '../src/core/newspaper.js';

function fresh(over = {}) { return createCityState({ name: 'Newsburg', seed: 2000, ...over }); }

test('generated issue reflects live city name, date, stats and masthead', () => {
  const s = fresh();
  s.monthIndex = 14;
  s.money = 12345;
  s.stats = { population: 1500, jobs: 800, approval: 72, landValue: 60, unemployment: 4, serviceCoverage: 55, pollution: 8, crime: 12 };
  s.demand = { R: 60, C: 30, I: 20 };
  s._power = { plantCount: 1, capacity: 600, load: 100, pct: 17, shortage: false };
  s._water = { capacity: 320, load: 50, pct: 16, shortage: false };
  s.lastDisaster = { type: 'tornado', monthIndex: 12, destroyed: 2, damaged: 3 };
  const issue = generateIssue(s, { seed: 5 });
  assert.equal(issue.masthead, MASTHEAD);
  assert.equal(issue.city, 'Newsburg');
  assert.equal(issue.date, 'Mar 2001');
  assert.ok(/COMES OF AGE|HOUSING BOOM|SHOPS REPORT|TOWN WITH PLANS|QUIET BOOM/.test(issue.headline));
  assert.ok(issue.lead.includes('Newsburg') || /\d/.test(issue.lead));
  assert.equal(issue.snapshot.population, 1500);
  assert.equal(issue.snapshot.approval, 72);
  assert.equal(issue.briefs.length, 5);
  assert.ok(issue.advice.column.includes('Miss Sim'));
  assert.ok(issue.advice.text.length > 20);
});

test('bankruptcy and low approval produce fitting lead stories and advice', () => {
  const s = fresh({ money: -9000 });
  s.stats = { population: 400, jobs: 50, approval: 25, unemployment: 35, pollution: 5, crime: 10, serviceCoverage: 10, landValue: 30, bankrupt: true };
  s.demand = { R: 0, C: 0, I: 0 };
  const issue = generateIssue(s);
  assert.ok(/TREASURY IN THE RED|MAYOR ON THE ROPES/.test(issue.headline));
  assert.ok(/jobs|taxes|power|water|crime|pollution|services/i.test(issue.advice.text));
});

test('annual and extra issues archive to the last 12 and ensureIssue fills empty papers', () => {
  const s = fresh();
  s.stats = { population: 100, jobs: 30, approval: 65, serviceCoverage: 20, unemployment: 6, pollution: 0, crime: 10, landValue: 50 };
  s.demand = { R: 30, C: 30, I: 30 };
  assert.equal(latestIssue(s), null);
  const first = ensureIssue(s);
  assert.ok(first && s.newspaper.issues.length === 1);
  for (let i = 0; i < 14; i++) publishIssue(s, { reason: 'annual' });
  assert.equal(s.newspaper.issues.length, 12);
  assert.equal(s.newspaper.issues.at(-1).id, 15);
  const extra = publishExtra(s, 'EXTRA! MAYOR OPENS PARK', 'A new park opened today.', 'Parks extra');
  assert.equal(extra.reason, 'extra');
  assert.equal(extra.headline, 'EXTRA! MAYOR OPENS PARK');
  assert.equal(latestIssue(s).id, extra.id);
  assert.equal(s.newspaper.issues.length, 12);
  assert.equal(s.newspaper.issues[0].id, 5);
});
