// The city state is a plain object. Every prompt reads from and writes to this
// single source of truth; caches and derived fields are rebuilt from it.
import { generateTerrain } from './terrain.js';
import { normalizeSeed } from './rng.js';
import { ZONE, DIFFICULTY, START_FUNDS } from './catalog.js';

export const STATE_VERSION = 1;

export function makeTile() {
  return {
    zone: ZONE.NONE, dense: false,
    road: false, rail: false, wire: false, pipe: false,
    bridge: false, building: null, landmark: null,
  };
}

export function createCityState(opts = {}) {
  const difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'medium';
  const seed = normalizeSeed(opts.seed ?? 2000);
  const terrain = opts.terrain || generateTerrain(seed);
  const size = terrain.size;
  const name = String(opts.name ?? 'Millbrook').trim().slice(0, 28) || 'Millbrook';
  const tiles = Array.from({ length: size * size }, makeTile);
  return {
    version: STATE_VERSION,
    name, seed, difficulty,
    scenarioId: opts.scenarioId || 'freeplay',
    startYear: opts.startYear || 2000,
    monthIndex: opts.monthIndex || 0,
    money: Math.round(opts.money ?? START_FUNDS[difficulty]),
    terrain, size, tiles,
    buildings: [],
    nextBuildingId: 1,
    taxRates: { R: 7, C: 7, I: 7 },
    funding: { police: 100, fire: 100, health: 100, education: 100, transit: 100 },
    bonds: [],
    ordinances: {},
    flags: { noDisasters: false, dayNight: true, autobudget: false },
    demand: { R: 34, C: 28, I: 22 },
    stats: {
      population: 0, jobs: 0, workforce: 0, employed: 0, unemployment: 0,
      approval: 68, happiness: 68, powerCapacity: 0, powerLoad: 0, powerPct: 0,
      waterCapacity: 0, waterLoad: 0, waterPct: 0, landValue: 50,
      crime: 0, pollution: 0, education: 0, health: 0,
    },
    history: [],
    ledger: { entries: [] },
    newspaper: { issues: [], lastRead: null },
    tutorial: { done: [] },
    milestones: [],
    events: [],
    fires: [],
    tornadoFx: null,
    lastDisaster: null,
    emergency: null,
    undo: null,
    _nextEventId: 1,
  };
}

export function idx(state, x, y) { return y * state.size + x; }

export function inMap(state, x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < state.size && y < state.size;
}

export function tileAt(state, x, y) {
  return inMap(state, x, y) ? state.tiles[y * state.size + x] : null;
}

export function terrainAt(state, x, y) {
  if (!inMap(state, x, y)) return null;
  const i = y * state.size + x;
  return {
    height: state.terrain.height[i],
    water: !!state.terrain.water[i],
    beach: !!state.terrain.beach[i],
    tree: !!state.terrain.tree[i],
    elevation: state.terrain.height[i],
  };
}

export function isWaterAt(state, x, y) {
  return inMap(state, x, y) && !!state.terrain.water[y * state.size + x];
}

export function buildingById(state, id) {
  return state.buildings.find(b => b.id === id) || null;
}

export function zoneAt(state, x, y) {
  const t = tileAt(state, x, y);
  return t ? t.zone : ZONE.NONE;
}

export function eachTile(state, fn) {
  for (let y = 0; y < state.size; y++) for (let x = 0; x < state.size; x++) fn(tileAt(state, x, y), x, y);
}

// Small event log used by the newspaper, tutorial and milestones later.
export function pushEvent(state, type, message, meta = {}) {
  const ev = { id: state._nextEventId++, monthIndex: state.monthIndex, type, message, ...meta };
  state.events.push(ev);
  if (state.events.length > 80) state.events.splice(0, state.events.length - 80);
  return ev;
}

// Derived caches (power grid, coverage maps) live on the state for fast
// rendering, but are non-enumerable so save payloads never include them.
export function setDerived(state, key, value) {
  Object.defineProperty(state, key, { value, writable: true, configurable: true, enumerable: false });
  return value;
}
