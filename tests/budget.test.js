import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx } from '../src/core/state.js';
import { placeBuilding, placeRoad, placeRail, placeWire } from '../src/core/actions.js';
import { projectBudget, monthlyBudget, issueBond, repayBond, totalDebt, bondInterest, projectedYearEnd } from '../src/core/budget.js';
import { SERVICE_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Budgetburg', seed: 2000, ...over }); }
function dryArea(s, w = 8, h = 8) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}
const svc = id => { const sp = SERVICE_BY_ID[id]; return { ...sp, kind: sp.kind, type: 'service', name: sp.name, source: sp.id, zone: sp.zone }; };

test('property tax scales with rates and tax base', () => {
  const s = fresh();
  s.stats.population = 1000; s.stats.jobsC = 300; s.stats.jobsI = 400; s.stats.landValue = 50;
  const p7 = projectBudget(s);
  assert.ok(p7.revenue.R > 0 && p7.revenue.C > 0 && p7.revenue.I > 0);
  assert.equal(p7.revenue.propertyTax, p7.revenue.R + p7.revenue.C + p7.revenue.I);
  s.taxRates.R = 14; s.taxRates.C = 14; s.taxRates.I = 14;
  const p14 = projectBudget(s);
  assert.ok(p14.revenue.propertyTax > p7.revenue.propertyTax * 1.8);
  // land value lifts the base
  s.stats.landValue = 90;
  assert.ok(projectBudget(s).revenue.propertyTax > p14.revenue.propertyTax);
});

test('service, utility and infrastructure upkeep lines appear as expenses', () => {
  const s = fresh({ money: 50000 });
  const a = dryArea(s, 8, 6);
  placeBuilding(s, svc('police'), a.x, a.y);
  placeBuilding(s, svc('fire'), a.x + 2, a.y);
  placeBuilding(s, svc('park'), a.x + 4, a.y);
  for (let x = a.x; x < a.x + 5; x++) placeRoad(s, x, a.y + 3);
  for (let x = a.x; x < a.x + 5; x++) placeRail(s, x, a.y + 4);
  placeWire(s, a.x, a.y + 5);
  const p = projectBudget(s);
  assert.equal(p.expenses.police, 45);
  assert.equal(p.expenses.fire, 45);
  assert.equal(p.expenses.parks, 5 + 0); // park upkeep
  assert.ok(p.expenses.infrastructure > 0);
  // 50% funding halves department line
  s.funding.police = 50;
  assert.equal(projectBudget(s).expenses.police, 23); // rounded 22.5
  assert.equal(projectBudget(s).expenses.fire, 45);
});

test('monthlyBudget moves cash, records YTD and history, and flags bankruptcy', () => {
  const s = fresh();
  s.stats.population = 500; s.stats.jobsC = 100; s.stats.jobsI = 100; s.stats.landValue = 50;
  const before = s.money;
  const p = monthlyBudget(s);
  assert.equal(s.money, before + p.net);
  assert.equal(s.finance.history.length, 1);
  assert.equal(s.finance.ytd.revenue.total, p.revenue.total);
  assert.equal(s.finance.ytd.expenses.total, p.expenses.total);
  monthlyBudget(s);
  assert.equal(s.finance.history.length, 2);
  assert.equal(s.finance.ytd.revenue.total, p.revenue.total * 2);
  const poor = fresh({ money: -6000 });
  poor.stats.population = 0; poor.stats.jobsC = 0; poor.stats.jobsI = 0;
  placeBuilding(poor, svc('hospital'), dryArea(poor, 4, 4).x, dryArea(poor, 4, 4).y);
  monthlyBudget(poor);
  assert.equal(poor.stats.bankrupt, true);
});

test('bonds add cash, charge interest, and can be repaid', () => {
  const s = fresh();
  const before = s.money;
  const r = issueBond(s, 10000, 0.08);
  assert.equal(r.ok, true);
  assert.equal(s.money, before + 10000);
  assert.equal(totalDebt(s), 10000);
  const p = projectBudget(s);
  assert.ok(Math.abs(p.expenses.bondInterest - 67) <= 1);
  assert.ok(projectedYearEnd(s) < s.money + 12 * 100);
  const bad = issueBond(s, 10000, 0.08);
  assert.equal(bad.ok, true);
  assert.equal(s.money, before + 20000);
  const rep = repayBond(s, r.bond.id);
  assert.equal(rep.ok, true);
  assert.equal(totalDebt(s), 10000);
  assert.equal(s.money, before + 10000);
  s.money = 10;
  assert.equal(repayBond(s, 2).ok, false);
  assert.equal(issueBond(s, -5).ok, false);
  assert.ok(bondInterest({ principal: 10000, rate: 0.08 }) > 66);
});
