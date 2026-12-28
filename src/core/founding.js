// Pure helpers for founding a city and checking for saved towns. The New City
// dialog and title screen use these so naming, seeds and starting funds stay
// consistent between UI, tests and future save/load code.
import { createCityState } from './state.js';
import { DIFFICULTY } from './catalog.js';
import { normalizeSeed } from './rng.js';

export const CITY_NAMES = [
  'Millbrook', 'Cedar Falls', 'Port Haven', 'New Prospect', 'Lakeview',
  'Fairmont', 'Riverton', 'Glenwood', 'Oakridge', 'Union Bay',
  'Harbor City', 'Springdale', 'Maple Grove', 'Redwood', 'Northfield',
];

export const SAVE_PREFIX = 'townsim.save.';

export function normalizeCityName(input) {
  const s = String(input ?? '').replace(/\s+/g, ' ').trim().slice(0, 28);
  return s || 'Millbrook';
}

export function normalizeCityOptions(opts = {}) {
  const difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'medium';
  const seed = normalizeSeed(opts.seed === '' || opts.seed === undefined ? 2000 : opts.seed);
  return {
    name: normalizeCityName(opts.name),
    difficulty,
    seed,
    scenarioId: opts.scenarioId || 'freeplay',
  };
}

export function foundCity(opts = {}) {
  const o = normalizeCityOptions(opts);
  return createCityState({ name: o.name, difficulty: o.difficulty, seed: o.seed, scenarioId: o.scenarioId });
}

export function randomCityName(rng = Math.random) {
  return CITY_NAMES[Math.floor(rng() * CITY_NAMES.length)];
}

export function randomSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return (a[0] % 900000) + 100000;
  }
  return Math.floor(Math.random() * 900000) + 100000;
}

export function listSaveKeys(storage) {
  const keys = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(SAVE_PREFIX)) keys.push(k);
    }
  } catch { /* ignore storage access errors */ }
  return keys;
}

export function hasSavedCity(storage = globalThis.localStorage) {
  if (!storage) return false;
  return listSaveKeys(storage).some(k => k.startsWith(SAVE_PREFIX) && (k.includes('slot') || k.includes('autosave')));
}
