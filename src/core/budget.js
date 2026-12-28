// Monthly municipal budget: property taxes, department upkeep, utilities,
// infrastructure maintenance, bond interest and cash projections.
import { SERVICE_BY_ID, PLANT_BY_ID } from './catalog.js';

const round2 = n => Math.round(n * 100) / 100;
const DEPT = { police: 'police', fire: 'fire', hospital: 'health', school: 'education', 'rail-station': 'transit' };
const PARK_KINDS = new Set(['park', 'stadium']);

export function taxBase(state) {
  const s = state.stats || {};
  const lv = s.landValue ?? 50;
  const factor = 0.75 + lv / 200;
  return {
    R: Math.round((s.population || 0) * 240 * factor),
    C: Math.round((s.jobsC || 0) * 280 * factor),
    I: Math.round((s.jobsI || 0) * 220 * factor),
  };
}

export function projectBudget(state) {
  const base = taxBase(state);
  const tax = state.taxRates || { R: 7, C: 7, I: 7 };
  const R = Math.round(base.R * tax.R / 100 / 12);
  const C = Math.round(base.C * tax.C / 100 / 12);
  const I = Math.round(base.I * tax.I / 100 / 12);
  const propertyTax = R + C + I;

  const funding = state.funding || {};
  const expenses = { police: 0, fire: 0, health: 0, education: 0, transit: 0, parks: 0, utilities: 0, infrastructure: 0, bondInterest: 0, ordinance: 0 };
  let roadTiles = 0, railTiles = 0, wireTiles = 0, pipeTiles = 0;
  for (const t of state.tiles) {
    if (t.road) roadTiles++;
    if (t.rail) railTiles++;
    if (t.wire) wireTiles++;
    if (t.pipe) pipeTiles++;
  }
  for (const b of state.buildings) {
    if (b.abandoned) continue;
    const up = Number(b.upkeep) || 0;
    if (b.kind === 'plant' || b.kind === 'pump' || b.kind === 'water-tower') { expenses.utilities += up; continue; }
    if (PARK_KINDS.has(b.kind)) { expenses.parks += up; continue; }
    const dept = DEPT[b.kind];
    if (dept) {
      const pct = funding[dept] ?? 100;
      expenses[dept] += up * pct / 100;
      continue;
    }
    expenses.parks += up;
  }
  expenses.infrastructure = round2(roadTiles * 0.25 + railTiles * 0.60 + wireTiles * 0.05 + pipeTiles * 0.05);
  for (const bond of state.bonds || []) expenses.bondInterest += (bond.principal || 0) * (bond.rate || 0.08) / 12;

  // Ordinances (optional hook; populated by ordinances.js)
  let ordinanceRevenue = 0, ordinanceExpense = 0;
  if (state._ordinanceSummary) {
    const os = state._ordinanceSummary;
    ordinanceRevenue = Math.max(0, os.net);
    ordinanceExpense = Math.max(0, -os.net);
  }
  expenses.ordinance = round2(ordinanceExpense);

  let revTotal = 0;
  for (const v of [R, C, I]) revTotal += v;
  revTotal += Math.round(ordinanceRevenue);
  const expValues = Object.values(expenses).map(v => Math.round(v));
  const expTotal = expValues.reduce((a, b) => a + b, 0);
  const revenue = { propertyTax, R, C, I, ordinance: Math.round(ordinanceRevenue), total: revTotal };
  const expensesOut = { ...expenses };
  for (const k of Object.keys(expensesOut)) expensesOut[k] = Math.round(expensesOut[k]);
  expensesOut.total = expTotal;
  const net = revTotal - expTotal;
  return { revenue, expenses: expensesOut, net, base, roadTiles, railTiles };
}

export function yearOf(state) { return state.startYear + Math.floor(state.monthIndex / 12); }
export function monthOf(state) { return state.monthIndex % 12; }

function ensureFinance(state) {
  if (!state.finance) state.finance = { last: null, history: [], ytd: { year: yearOf(state), revenue: { propertyTax: 0, ordinance: 0, total: 0 }, expenses: { police: 0, fire: 0, health: 0, education: 0, transit: 0, parks: 0, utilities: 0, infrastructure: 0, bondInterest: 0, ordinance: 0, total: 0 }, net: 0 } };
  return state.finance;
}

export function monthlyBudget(state) {
  const p = projectBudget(state);
  ensureFinance(state);
  const y = yearOf(state);
  if (state.finance.ytd.year !== y) {
    state.finance.ytd = { year: y, revenue: { propertyTax: 0, ordinance: 0, total: 0 }, expenses: { police: 0, fire: 0, health: 0, education: 0, transit: 0, parks: 0, utilities: 0, infrastructure: 0, bondInterest: 0, ordinance: 0, total: 0 }, net: 0 };
  }
  state.money += p.net;
  const ytd = state.finance.ytd;
  for (const k of ['propertyTax', 'ordinance', 'total']) ytd.revenue[k] += p.revenue[k] || 0;
  for (const k of ['police', 'fire', 'health', 'education', 'transit', 'parks', 'utilities', 'infrastructure', 'bondInterest', 'ordinance', 'total']) ytd.expenses[k] += p.expenses[k] || 0;
  ytd.net += p.net;
  state.finance.last = { monthIndex: state.monthIndex, revenue: p.revenue, expenses: p.expenses, net: p.net };
  state.finance.history.push({ monthIndex: state.monthIndex, revenue: p.revenue.total, expenses: p.expenses.total, net: p.net, money: Math.round(state.money) });
  if (state.finance.history.length > 240) state.finance.history.splice(0, state.finance.history.length - 240);
  state.stats.bankrupt = state.money < -5000;
  return p;
}

export function monthlyNet(state) { return projectBudget(state).net; }
export function projectedYearEnd(state) {
  const p = projectBudget(state);
  const remaining = 12 - monthOf(state);
  return Math.round(state.money + p.net * remaining);
}

export function issueBond(state, principal = 10000, rate = 0.08) {
  if (!Number.isFinite(principal) || principal <= 0) return { ok: false, error: 'Invalid bond amount.' };
  if ((state.bonds?.length || 0) >= 5) return { ok: false, error: 'The bond market is closed to this city (five bonds outstanding).' };
  state.bonds = state.bonds || [];
  state.nextBondId = state.nextBondId || 1;
  const bond = { id: state.nextBondId++, principal: Math.round(principal), rate, issuedMonth: state.monthIndex, remaining: Math.round(principal) };
  state.bonds.push(bond);
  state.money += bond.principal;
  state.ledger?.entries.push({ monthIndex: state.monthIndex, amount: bond.principal, label: 'Bond issued', bondId: bond.id });
  return { ok: true, bond };
}

export function bondInterest(bond) { return round2((bond.principal || 0) * (bond.rate || 0.08) / 12); }

export function repayBond(state, id) {
  const bond = (state.bonds || []).find(b => b.id === id);
  if (!bond) return { ok: false, error: 'No such bond.' };
  if (state.money < bond.remaining) return { ok: false, error: `Need $${bond.remaining.toLocaleString('en-US')} to retire this bond.` };
  state.money -= bond.remaining;
  state.bonds = state.bonds.filter(b => b.id !== id);
  state.ledger?.entries.push({ monthIndex: state.monthIndex, amount: -bond.remaining, label: 'Bond repaid', bondId: bond.id });
  return { ok: true, amount: bond.remaining };
}

export function totalDebt(state) { return (state.bonds || []).reduce((a, b) => a + (b.remaining || b.principal || 0), 0); }


export function setTaxRate(state, sector, value) {
  if (!['R', 'C', 'I'].includes(sector)) return null;
  const v = Math.max(0, Math.min(20, Math.round(Number(value) || 0)));
  state.taxRates = state.taxRates || { R: 7, C: 7, I: 7 };
  state.taxRates[sector] = v;
  return v;
}

export function setFunding(state, dept, value) {
  if (!['police', 'fire', 'health', 'education', 'transit'].includes(dept)) return null;
  const v = Math.max(0, Math.min(100, Math.round((Number(value) || 0) / 5) * 5));
  state.funding = state.funding || {};
  state.funding[dept] = v;
  return v;
}
