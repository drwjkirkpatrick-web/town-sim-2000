// Scenario setups and goal evaluation: Free Play, Harbor Rebound, Millennium Boom.
import { createCityState, idx } from './state.js';
import { foundCity, normalizeCityOptions } from './founding.js';
import { placeBuilding, placeRoad, setZone, placeWire } from './actions.js';
import { ZONE, PLANT_BY_ID } from './catalog.js';

export const SCENARIOS = [
  { id: 'freeplay', name: 'Free Play', blurb: 'Open-ended town building — no goal but your own.', goal: null },
  { id: 'harbor', name: 'Harbor Rebound', blurb: 'A storm-battered waterfront town needs jobs, hope and 2,500 residents. Reach 2,500 people with 55% approval.', goal: 'pop2500_approval55' },
  { id: 'millennium', name: 'Millennium Boom', blurb: 'Ride the new century: grow to 5,000 residents while keeping the treasury in the black.', goal: 'pop5000_positive' },
];
export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map(s => [s.id, s]));

function dryArea(s, w = 8, h = 6) {
  for (let y = 6; y < s.size - h - 6; y++) for (let x = 4; x < s.size - w - 4; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(s, xx, yy); if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
    if (ok) return { x, y };
  }
  return { x: 8, y: 8 };
}

function makeHouse(s, x, y, opts = {}) {
  const r = placeBuilding(s, {
    kind: 'R', type: 'R', name: opts.name || 'Cottage', w: 1, h: 1, cost: 0, level: 1,
    variant: opts.variant || 0, source: 'scenario',
  }, x, y);
  if (r.ok) {
    r.building.popCapacity = opts.cap || 8;
    r.building.residents = opts.abandoned ? 0 : (opts.residents ?? 6);
    r.building.abandoned = !!opts.abandoned;
    r.building.source = 'growth'; // participates in population/abandonment rules
    r.building.family = 'house';
  }
  return r.ok ? r.building : null;
}

export function setupScenario(id = 'freeplay', opts = {}) {
  const base = normalizeCityOptions(opts);
  const def = SCENARIO_BY_ID[id] || SCENARIO_BY_ID.freeplay;
  if (def.id === 'freeplay') return foundCity(base);
  const seed = opts.seed && String(opts.seed) !== '2000' ? base.seed : (def.id === 'harbor' ? 2001 : 2002);
  const state = createCityState({
    name: base.name && base.name !== 'Millbrook' ? base.name : def.name,
    difficulty: base.difficulty, seed, money: def.id === 'harbor' ? 8000 : 12000,
    scenarioId: def.id, startYear: 2000,
  });
  state.flags.scenarioWon = false;
  const a = dryArea(state, 9, 7);
  // Main street for both scenarios
  for (let x = a.x; x < a.x + 8; x++) { placeRoad(state, x, a.y + 3); placeRoad(state, x, a.y + 4); }
  if (def.id === 'harbor') {
    // Storm-battered waterfront: a few surviving cottages, two derelict lots, an old works.
    makeHouse(state, a.x, a.y, { name: 'Salt Air Cottage', residents: 7, variant: 0 });
    makeHouse(state, a.x + 2, a.y, { name: 'Mended Roof House', residents: 6, variant: 1 });
    makeHouse(state, a.x + 4, a.y, { name: 'Empty Cottage', abandoned: true, variant: 2 });
    makeHouse(state, a.x + 6, a.y, { name: 'Driftwood House', residents: 4, variant: 3 });
    makeHouse(state, a.x, a.y + 1, { name: 'Flooded Bungalow', abandoned: true, variant: 4 });
    makeHouse(state, a.x + 2, a.y + 1, { name: 'Harbor Cottage', residents: 6, variant: 5 });
    const w = PLANT_BY_ID.wind;
    placeBuilding(state, { ...w, kind: 'plant', type: 'plant', source: 'wind', zone: null }, a.x + 5, a.y + 1);
  } else {
    for (let k = 0; k < 4; k++) makeHouse(state, a.x + k * 2, a.y, { name: ['Mill Crescent', 'Century Row', 'Boom Cottage', 'Prospect House'][k], residents: 7, variant: k });
    for (let k = 0; k < 3; k++) placeBuilding(state, { kind: 'R', type: 'R', name: 'New Lot', w: 1, h: 1, cost: 0, level: 1, variant: k + 2 }, a.x + k * 2, a.y + 1);
    setZone(state, a.x + 3, a.y + 1, ZONE.C, false);
    setZone(state, a.x + 4, a.y + 1, ZONE.C, false);
  }
  state.money = def.id === 'harbor' ? 8000 : 12000;
  return state;
}

export function evaluateScenario(state) {
  const def = SCENARIO_BY_ID[state.scenarioId] || SCENARIO_BY_ID.freeplay;
  const pop = Math.round(state.stats?.population || 0);
  const approval = Math.round(state.stats?.approval ?? 68);
  const goals = [];
  if (def.id === 'harbor') {
    goals.push({ label: 'Population', current: pop, target: 2500, ok: pop >= 2500, fmt: 'int' });
    goals.push({ label: 'Approval', current: approval, target: 55, ok: approval >= 55, fmt: 'pct' });
  } else if (def.id === 'millennium') {
    goals.push({ label: 'Population', current: pop, target: 5000, ok: pop >= 5000, fmt: 'int' });
    goals.push({ label: 'Treasury', current: Math.round(state.money), target: 1, ok: state.money > 0, fmt: 'money' });
  }
  const completed = def.id === 'freeplay' ? false : goals.length > 0 && goals.every(g => g.ok);
  const progress = goals.length ? goals.reduce((sum, g) => sum + Math.min(1, Math.max(0, g.current / g.target)), 0) / goals.length : 0;
  return { id: def.id, name: def.name, blurb: def.blurb, goals, completed, progress };
}

export function scenarioGoalText(state) {
  const ev = evaluateScenario(state);
  if (ev.id === 'freeplay') return '';
  if (ev.completed) return '✓ COMPLETE';
  return ev.goals.map(g => g.fmt === 'money' ? `${g.label} ${g.current < 0 ? '-$' : '$'}${Math.abs(g.current).toLocaleString('en-US')}` : g.fmt === 'pct' ? `${g.label} ${g.current}%/${g.target}%` : `${g.label} ${g.current.toLocaleString('en-US')}/${g.target.toLocaleString('en-US')}`).join(' · ');
}
