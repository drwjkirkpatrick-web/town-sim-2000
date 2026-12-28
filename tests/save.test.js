import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityState, idx, tileAt } from '../src/core/state.js';
import { setZone, placeRoad, placeBuilding, raiseTile } from '../src/core/actions.js';
import { ZONE } from '../src/core/catalog.js';
import {
  SAVE_VERSION, ALL_SLOTS, slotKey, encodeSave, decodeSave, saveToSlot, loadFromSlot,
  deleteSlot, listSlots, latestSave, autosave, exportCity, importCity,
} from '../src/core/save.js';
import { SAVE_PREFIX } from '../src/core/founding.js';

class FakeStorage {
  constructor() { this.data = new Map(); }
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(k) { return this.data.has(k) ? this.data.get(k) : null; }
  setItem(k, v) { this.data.set(k, String(v)); }
  removeItem(k) { this.data.delete(k); }
}

function drySpot(s, w = 1, h = 1) {
  for (let y = 4; y < s.size - h - 4; y++) for (let x = 4; x < s.size - w - 4; x++) {
    let ok = true;
    for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(s, xx, yy);
      if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  throw new Error('no dry spot');
}

function sampleCity() {
  const s = createCityState({ name: 'Saveburg', seed: 4321, difficulty: 'hard' });
  const a = drySpot(s, 2, 2);
  placeBuilding(s, { kind: 'police', name: 'Police Station', w: 2, h: 2, cost: 500 }, a.x, a.y);
  const b = drySpot(s, 3, 3);
  setZone(s, b.x, b.y, ZONE.R, true);
  placeRoad(s, b.x + 1, b.y);
  raiseTile(s, b.x + 2, b.y + 1);
  s.monthIndex = 37; s.money = 12345; s.taxRates.I = 11;
  s.ordinances.proReading = true;
  s.newspaper.issues.push({ id: 1, headline: 'Test headline' });
  return s;
}

test('save payload is versioned and restores every layer and derived field', () => {
  const s = sampleCity();
  const payload = encodeSave(s, { now: 111 });
  assert.equal(payload.version, SAVE_VERSION);
  assert.match(slotKey('slot1'), /^townsim\.save\.v1\.slot1$/);
  const raw = JSON.stringify(payload);
  assert.ok(!raw.includes('"undo"') || raw.includes('"undo":null'));
  const res = decodeSave(raw);
  assert.equal(res.ok, true);
  const r = res.state;
  assert.equal(r.name, 'Saveburg');
  assert.equal(r.seed, 4321);
  assert.equal(r.difficulty, 'hard');
  assert.equal(r.monthIndex, 37);
  assert.equal(r.money, 12345);
  assert.equal(r.taxRates.I, 11);
  assert.equal(r.ordinances.proReading, true);
  assert.equal(r.buildings.length, 1);
  assert.equal(r.buildings[0].name, 'Police Station');
  assert.ok(r.terrain.height instanceof Uint8Array);
  assert.deepEqual(Array.from(r.terrain.height), Array.from(s.terrain.height));
  assert.deepEqual(r.tiles, s.tiles);
  assert.deepEqual(r.newspaper.issues, s.newspaper.issues);
  assert.equal(r.undo, null);
  assert.equal(payload.meta.name, 'Saveburg');
  assert.equal(payload.meta.date, 'Feb 2003');
});

test('slots round-trip, list metadata and delete without touching other slots', () => {
  const st = new FakeStorage();
  const s = sampleCity();
  const r = saveToSlot(st, 'slot1', s, { now: 1000 });
  assert.equal(r.ok, true);
  assert.equal(st.getItem(slotKey('slot1')) !== null, true);
  const loaded = loadFromSlot(st, 'slot1');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.name, 'Saveburg');
  assert.equal(loaded.savedAt, 1000);
  let slots = listSlots(st);
  assert.equal(slots.length, ALL_SLOTS.length);
  assert.equal(slots.find(x => x.slot === 'slot1').empty, false);
  assert.equal(slots.find(x => x.slot === 'slot2').empty, true);
  assert.equal(slots.find(x => x.slot === 'slot1').meta.population, 0);
  assert.equal(deleteSlot(st, 'slot1'), true);
  assert.equal(loadFromSlot(st, 'slot1').ok, false);
  assert.equal(deleteSlot(st, 'autosave'), false);
  // bad inputs
  assert.equal(saveToSlot(st, 'nope', s).ok, false);
  assert.equal(loadFromSlot(st, 'slot2').ok, false);
});

test('autosave is separate from manual slots and latestSave picks newest', () => {
  const st = new FakeStorage();
  const s = sampleCity();
  saveToSlot(st, 'slot1', s, { now: 100 });
  autosave(st, s, { now: 200 });
  assert.ok(st.getItem(slotKey('autosave')));
  assert.ok(st.getItem(slotKey('slot1')));
  assert.equal(latestSave(st).slot, 'autosave');
  saveToSlot(st, 'slot2', s, { now: 300 });
  assert.equal(latestSave(st).slot, 'slot2');
  deleteSlot(st, 'slot2');
  assert.equal(latestSave(st).slot, 'autosave');
  assert.equal(latestSave(new FakeStorage()), null);
});

test('corrupt, empty and future-version saves fail gracefully', () => {
  assert.equal(decodeSave('not json').ok, false);
  assert.equal(decodeSave('{}').ok, false);
  assert.equal(decodeSave(JSON.stringify({ version: 99, city: {} })).ok, false);
  const s = sampleCity();
  const payload = encodeSave(s);
  payload.city.tiles.pop();
  const bad = decodeSave(JSON.stringify(payload));
  assert.equal(bad.ok, false);
  assert.match(bad.error, /Tile layer/);
  const st = new FakeStorage();
  st.setItem(slotKey('slot1'), '{oops');
  assert.equal(loadFromSlot(st, 'slot1').ok, false);
  assert.equal(listSlots(st).find(x => x.slot === 'slot1').empty, true);
});

test('export/import JSON preserves the city and rejects junk', () => {
  const s = sampleCity();
  const text = exportCity(s, { now: 500 });
  assert.match(text, /\n/);
  const res = importCity(text);
  assert.equal(res.ok, true);
  assert.equal(res.state.name, 'Saveburg');
  assert.equal(res.state.buildings.length, 1);
  assert.equal(importCity('[]').ok, false);
  assert.equal(importCity('{"version":1}').ok, false);
  // storage keys stay under the expected prefix so title Continue detection works
  assert.ok(slotKey('slot1').startsWith(SAVE_PREFIX));
});
