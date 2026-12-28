// Web Audio sound desk: synthesized UI blips, cash chimes, sirens and a
// gentle optional pad. No AudioContext exists until a user gesture unlocks it.
const STORAGE_KEY = 'townsim.sound.v1';

export function createSoundEngine({ storage = globalThis.localStorage, AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext, onChange = null } = {}) {
  const prefs = { master: true, sfx: true, music: false };
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) Object.assign(prefs, JSON.parse(raw));
  } catch { /* ignore */ }
  let ctx = null;
  let musicTimer = null;
  let musicNodes = [];
  function persist() {
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
    onChange?.(prefs);
  }
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); return ctx; }
    if (!AudioContextClass) return null;
    try { ctx = new AudioContextClass(); } catch { ctx = null; }
    return ctx;
  }
  function tone(freq, dur, type = 'square', gain = 0.04, slideTo = null, delay = 0) {
    if (!ctx || !prefs.master || !prefs.sfx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  const SFX = {
    click: () => tone(720, 0.03, 'square', 0.025),
    build: () => { tone(180, 0.08, 'triangle', 0.06, 110); tone(260, 0.06, 'square', 0.03, 190, 0.04); },
    cash: () => { tone(1320, 0.06, 'square', 0.035); tone(1760, 0.09, 'square', 0.03, null, 0.06); },
    bulldoze: () => tone(90, 0.18, 'sawtooth', 0.06, 45),
    error: () => tone(150, 0.15, 'square', 0.05, 95),
    siren: () => { tone(620, 0.3, 'sawtooth', 0.045, 880); tone(880, 0.3, 'sawtooth', 0.045, 620, 0.3); },
    chime: () => { tone(523, 0.12, 'triangle', 0.04); tone(659, 0.12, 'triangle', 0.04, null, 0.1); tone(784, 0.22, 'triangle', 0.04, null, 0.2); },
  };
  function play(name) {
    if (!prefs.master || !prefs.sfx) return;
    if (!ctx) return; // never create a context implicitly
    try { SFX[name]?.(); } catch { /* audio failures are non-fatal */ }
  }
  function schedulePad() {
    if (!ctx || !prefs.music || !prefs.master) return;
    const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]];
    let step = 0;
    const playChord = () => {
      if (!ctx || !prefs.music || !prefs.master) return;
      const chord = chords[step++ % chords.length];
      const t0 = ctx.currentTime + 0.05;
      for (const f of chord) {
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = f / 2;
        g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.028, t0 + 1.2); g.gain.linearRampToValueAtTime(0.0001, t0 + 3.6);
        osc.connect(g).connect(ctx.destination); osc.start(t0); osc.stop(t0 + 3.8); musicNodes.push(osc);
      }
    };
    playChord();
    musicTimer = setInterval(playChord, 3800);
  }
  function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }
  function setMusic(on) { prefs.music = !!on; if (prefs.music) { ensure(); stopMusic(); schedulePad(); } else stopMusic(); persist(); }
  function setSfx(on) { prefs.sfx = !!on; persist(); }
  function setMaster(on) { prefs.master = !!on; if (!prefs.master) stopMusic(); else if (prefs.music) { ensure(); schedulePad(); } persist(); }
  return { prefs, ensure, play, setMusic, setSfx, setMaster, stopMusic, isUnlocked: () => !!ctx, _testChordCount: () => musicNodes.length };
}
