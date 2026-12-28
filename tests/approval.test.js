import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, setDerived } from '../src/core/state.js';
import { computeApproval, advisorNotes, approvalMood } from '../src/core/approval.js';
import { setOrdinance, updateOrdinances } from '../src/core/ordinances.js';
import { placeBuilding } from '../src/core/actions.js';
import { SERVICE_BY_ID } from '../src/core/catalog.js';

function fresh(over = {}) { return createCityState({ name: 'Polltown', seed: 2000, ...over }); }
function dryArea(s, w = 6, h = 6) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 6; x < s.size - w - 6; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  throw new Error('no dry area');
}
const svc = id => { const sp = SERVICE_BY_ID[id]; return { ...sp, kind: sp.kind, type: 'service', name: sp.name, source: sp.id, zone: sp.zone }; };

test('approval falls when taxes rise and rises with services and parks', () => {
  const s = fresh({ money: 30000 });
  updateOrdinances(s);
  s.stats.serviceCoverage = 30; s.stats.landValue = 50; s.stats.pollution = 0; s.stats.crime = 10; s.stats.unemployment = 0;
  const base = computeApproval(s);
  s.taxRates.R = 20; s.taxRates.C = 20; s.taxRates.I = 20;
  const taxed = computeApproval(s);
  assert.ok(taxed < base - 10, `${base} -> ${taxed}`);
  s.taxRates = { R: 7, C: 7, I: 7 };
  s.stats.serviceCoverage = 70;
  assert.ok(computeApproval(s) > base + 5);
  const a = dryArea(s, 4, 4);
  placeBuilding(s, svc('park'), a.x, a.y);
  updateOrdinances(s);
  const withPark = computeApproval(s);
  setOrdinance(s, 'beautification', true); updateOrdinances(s);
  assert.ok(computeApproval(s) > withPark);
});

test('approval is clamped and mood labels follow thresholds', () => {
  const s = fresh();
  updateOrdinances(s);
  s.stats.serviceCoverage = 0; s.stats.pollution = 100; s.stats.crime = 100; s.stats.unemployment = 100; s.taxRates = { R: 20, C: 20, I: 20 };
  assert.equal(computeApproval(s), 0);
  s.stats.serviceCoverage = 100; s.stats.landValue = 100; s.stats.pollution = 0; s.stats.crime = 0; s.stats.unemployment = 0; s.taxRates = { R: 0, C: 0, I: 0 };
  assert.equal(computeApproval(s), 100);
  assert.equal(approvalMood(75).label, 'Popular');
  assert.equal(approvalMood(55).label, 'Steady');
  assert.equal(approvalMood(40).label, 'Restless');
  assert.equal(approvalMood(20).label, 'On the ropes');
});

test('advisor notes name the live problems: unemployment, power, water, taxes', () => {
  const s = fresh();
  updateOrdinances(s);
  s.stats.unemployment = 25; s.stats.approval = 40; s.stats.population = 500; s.stats.jobs = 100; s.stats.vacantHomes = 5;
  setDerived(s, '_power', { plantCount: 0, capacity: 0, load: 0, pct: 0, shortage: false });
  setDerived(s, '_water', { capacity: 0, load: 0, pct: 0, shortage: false });
  let notes = advisorNotes(s);
  assert.equal(notes.length, 4);
  assert.ok(notes.some(n => n.role === 'Planning' && /Unemployment/i.test(n.text)));
  assert.ok(notes.some(n => n.role === 'Public Works' && /no power plant/i.test(n.text)));
  s.taxRates = { R: 18, C: 18, I: 18 };
  notes = advisorNotes(s);
  assert.ok(notes.some(n => n.role === 'Budget Office' && /Taxes average/i.test(n.text)));
  s.taxRates = { R: 7, C: 7, I: 7 };
  setDerived(s, '_power', { plantCount: 1, capacity: 100, load: 50, pct: 50, shortage: false });
  setDerived(s, '_water', { capacity: 100, load: 150, pct: 150, shortage: true });
  notes = advisorNotes(s);
  assert.ok(notes.some(n => n.role === 'Public Works' && /Water demand/i.test(n.text)));
});
