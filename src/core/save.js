// Versioned persistence for Town Sim 2000. Pure serialization + injected
// storage so node tests can exercise every slot without a browser.
import { formatGameDate } from './clock.js';
import { SAVE_PREFIX } from './founding.js';

export const SAVE_VERSION = 1;
export const SLOTS = ['slot1', 'slot2', 'slot3'];
export const AUTOSAVE_SLOT = 'autosave';
export const ALL_SLOTS = [...SLOTS, AUTOSAVE_SLOT];

export function slotKey(slot) { return `${SAVE_PREFIX}v${SAVE_VERSION}.${slot}`; }

export function stateMeta(state) {
  const date = formatGameDate(state.startYear, state.monthIndex);
  return {
    name: state.name,
    date: date.label,
    monthIndex: state.monthIndex,
    population: Math.round(state.stats?.population || 0),
    money: Math.round(state.money),
    difficulty: state.difficulty,
    scenarioId: state.scenarioId,
    seed: state.seed,
  };
}

export function encodeState(state) {
  const { undo, terrain, ...rest } = state;
  return {
    ...rest,
    terrain: {
      size: terrain.size, seed: terrain.seed, center: terrain.center, meta: terrain.meta,
      height: Array.from(terrain.height),
      water: Array.from(terrain.water),
      tree: Array.from(terrain.tree),
      beach: Array.from(terrain.beach),
    },
    undo: null,
  };
}

export function decodeState(city) {
  if (!city || typeof city !== 'object') throw new Error('Missing city payload');
  const size = city.size;
  if (!Number.isInteger(size) || size < 8 || size > 256) throw new Error('Invalid map size');
  const t = city.terrain;
  if (!t || !Array.isArray(t.height) || !Array.isArray(t.water) || !Array.isArray(t.tree) || !Array.isArray(t.beach)) {
    throw new Error('Missing terrain layers');
  }
  const n = size * size;
  for (const layer of [t.height, t.water, t.tree, t.beach]) {
    if (layer.length !== n) throw new Error('Terrain layer has wrong length');
  }
  if (!Array.isArray(city.tiles) || city.tiles.length !== n) throw new Error('Tile layer has wrong length');
  if (!Array.isArray(city.buildings)) throw new Error('Missing buildings');
  if (!Number.isFinite(city.money)) throw new Error('Invalid treasury');
  return {
    ...city,
    undo: null,
    terrain: {
      size, seed: t.seed, center: t.center || { x: Math.floor(size * 0.4), y: Math.floor(size * 0.42) },
      meta: t.meta || {}, height: Uint8Array.from(t.height), water: Uint8Array.from(t.water),
      tree: Uint8Array.from(t.tree), beach: Uint8Array.from(t.beach),
    },
  };
}

export function encodeSave(state, { now = Date.now() } = {}) {
  return {
    version: SAVE_VERSION,
    savedAt: now,
    meta: stateMeta(state),
    city: encodeState(state),
  };
}

export function decodeSave(input, { allowFuture = false } = {}) {
  let obj = input;
  if (typeof input === 'string') {
    try { obj = JSON.parse(input); } catch { return { ok: false, error: 'That file is not valid JSON.' }; }
  }
  if (!obj || typeof obj !== 'object') return { ok: false, error: 'Empty save data.' };
  if (obj.version !== SAVE_VERSION) {
    return { ok: false, error: `Unsupported save version ${obj.version ?? 'unknown'} (expected ${SAVE_VERSION}).` };
  }
  try {
    return { ok: true, savedAt: obj.savedAt || 0, meta: obj.meta || {}, state: decodeState(obj.city) };
  } catch (err) {
    return { ok: false, error: `Save is damaged: ${err.message}` };
  }
}

export function saveToSlot(storage, slot, state, opts = {}) {
  if (!ALL_SLOTS.includes(slot)) return { ok: false, error: 'Unknown save slot.' };
  try {
    const payload = encodeSave(state, opts);
    storage.setItem(slotKey(slot), JSON.stringify(payload));
    return { ok: true, slot, payload, meta: payload.meta };
  } catch (err) {
    return { ok: false, error: `Could not save: ${err.message}` };
  }
}

export function loadFromSlot(storage, slot) {
  if (!ALL_SLOTS.includes(slot)) return { ok: false, error: 'Unknown save slot.' };
  let raw;
  try { raw = storage.getItem(slotKey(slot)); } catch (err) { return { ok: false, error: `Storage unavailable: ${err.message}` }; }
  if (!raw) return { ok: false, error: 'That slot is empty.' };
  const result = decodeSave(raw);
  return result.ok ? { ...result, slot } : result;
}

export function deleteSlot(storage, slot) {
  if (!SLOTS.includes(slot)) return false; // autosave is not manually deleted
  try { storage.removeItem(slotKey(slot)); return true; } catch { return false; }
}

export function listSlots(storage) {
  return ALL_SLOTS.map(slot => {
    let meta = null, savedAt = 0, empty = true;
    try {
      const raw = storage.getItem(slotKey(slot));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SAVE_VERSION && parsed.meta) {
          meta = parsed.meta; savedAt = parsed.savedAt || 0; empty = false;
        }
      }
    } catch { /* report as empty/corrupt */ }
    return { slot, empty, meta, savedAt };
  });
}

export function latestSave(storage) {
  const entries = listSlots(storage).filter(e => !e.empty);
  if (!entries.length) return null;
  entries.sort((a, b) => (b.savedAt - a.savedAt) || (b.slot === AUTOSAVE_SLOT ? 1 : -1));
  return entries[0];
}

export function autosave(storage, state, opts = {}) {
  return saveToSlot(storage, AUTOSAVE_SLOT, state, opts);
}

export function exportCity(state, opts = {}) {
  return JSON.stringify(encodeSave(state, opts), null, 2);
}

export function importCity(json) {
  return decodeSave(json);
}
