import test from 'node:test';
import assert from 'node:assert/strict';
import { createSoundEngine } from '../src/audio/sound.js';

class FakeStorage { constructor() { this.d = new Map(); } getItem(k) { return this.d.get(k) ?? null; } setItem(k, v) { this.d.set(k, String(v)); } }
function fakeCtx() {
  return class {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    resume() { this.state = 'running'; }
    createOscillator() { return { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect(n) { return n; }, start() {}, stop() {} }; }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect(n) { return n; } }; }
  };
}

test('no AudioContext is created before a user gesture; play is a safe no-op', () => {
  const e = createSoundEngine({ storage: new FakeStorage(), AudioContextClass: fakeCtx() });
  assert.equal(e.isUnlocked(), false);
  e.play('click'); e.play('cash'); e.play('nope');
  assert.equal(e.isUnlocked(), false);
  assert.equal(createSoundEngine({ storage: new FakeStorage(), AudioContextClass: null }).ensure(), null);
});

test('ensure unlocks audio and sfx/music/master toggles behave', () => {
  const st = new FakeStorage();
  const e = createSoundEngine({ storage: st, AudioContextClass: fakeCtx() });
  assert.ok(e.ensure());
  assert.equal(e.isUnlocked(), true);
  e.play('click'); e.play('siren');
  e.setSfx(false); e.play('click');
  assert.equal(e.prefs.sfx, false);
  e.setMaster(false);
  assert.equal(e.prefs.master, false);
  e.setMaster(true);
  e.setMusic(true);
  assert.equal(e.prefs.music, true);
  assert.ok(e._testChordCount() > 0);
  e.setMusic(false);
  assert.equal(e.prefs.music, false);
  const stored = JSON.parse(st.getItem('townsim.sound.v1'));
  assert.equal(stored.master, true); assert.equal(stored.music, false); assert.equal(stored.sfx, false);
});

test('engine is safe with unavailable Web Audio', () => {
  const e = createSoundEngine({ storage: new FakeStorage(), AudioContextClass: null });
  assert.equal(e.ensure(), null);
  assert.doesNotThrow(() => { e.play('build'); e.setMusic(true); e.setMusic(false); });
});
