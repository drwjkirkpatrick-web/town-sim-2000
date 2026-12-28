import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCityName, normalizeCityOptions, foundCity, CITY_NAMES,
  hasSavedCity, listSaveKeys, randomCityName, SAVE_PREFIX,
} from '../src/core/founding.js';
import { START_FUNDS } from '../src/core/catalog.js';

test('city names normalise whitespace, length and blanks', () => {
  assert.equal(normalizeCityName('  New   Prospect  '), 'New Prospect');
  assert.equal(normalizeCityName('   '), 'Millbrook');
  assert.equal(normalizeCityName(undefined), 'Millbrook');
  assert.equal(normalizeCityName('A'.repeat(80)).length, 28);
  assert.ok(CITY_NAMES.includes('Millbrook'));
  assert.ok(CITY_NAMES.includes(randomCityName(() => 0)));
});

test('normalizeCityOptions locks difficulty, seed and scenario defaults', () => {
  assert.deepEqual(normalizeCityOptions({}), { name: 'Millbrook', difficulty: 'medium', seed: 2000, scenarioId: 'freeplay' });
  assert.equal(normalizeCityOptions({ difficulty: 'nope' }).difficulty, 'medium');
  assert.equal(normalizeCityOptions({ seed: '' }).seed, 2000);
  assert.equal(normalizeCityOptions({ seed: 'cedar' }).seed, normalizeCityOptions({ seed: 'cedar' }).seed);
  assert.notEqual(normalizeCityOptions({ seed: 'cedar' }).seed, 2000);
  assert.equal(normalizeCityOptions({ scenarioId: 'harbor' }).scenarioId, 'harbor');
});

test('foundCity creates a named playable town with difficulty funds', () => {
  const easy = foundCity({ name: 'Easy Town', difficulty: 'easy', seed: 2000 });
  assert.equal(easy.name, 'Easy Town');
  assert.equal(easy.money, START_FUNDS.easy);
  assert.equal(easy.difficulty, 'easy');
  assert.equal(easy.tiles.length, 64 * 64);
  assert.equal(easy.scenarioId, 'freeplay');
  const hard = foundCity({ name: 'Hard Luck', difficulty: 'hard', seed: 777 });
  assert.equal(hard.money, START_FUNDS.hard);
  const a = foundCity({ name: 'Same', seed: 1234 });
  const b = foundCity({ name: 'Same', seed: 1234 });
  assert.deepEqual(a.terrain.height, b.terrain.height);
  const c = foundCity({ name: 'Other', seed: 1235 });
  assert.notDeepEqual(a.terrain.height, c.terrain.height);
});

test('save detection lists only townsim save keys', () => {
  const fake = {
    data: { [SAVE_PREFIX + 'v1.slot1']: '{}', other: 'x' },
    get length() { return Object.keys(this.data).length; },
    key(i) { return Object.keys(this.data)[i]; },
  };
  assert.equal(hasSavedCity(fake), true);
  assert.deepEqual(listSaveKeys(fake), [SAVE_PREFIX + 'v1.slot1']);
  assert.equal(hasSavedCity({ length: 0, key: () => null }), false);
  assert.equal(hasSavedCity(null), false);
});
