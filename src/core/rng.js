// Deterministic randomness for a town that can be saved, reloaded and tested.
// Simulation code must never call Math.random(); use createRng(seed) instead.

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  if (typeof seed === 'string' && seed.trim() !== '') return hashString(seed.trim());
  return 2000;
}

// Small, fast, well-distributed 32-bit PRNG. Returns floats in [0, 1).
export function mulberry32(seed) {
  let a = normalizeSeed(seed);
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stateless 2D hash → [0,1). Used by terrain noise and per-tile artwork so
// visuals never consume the simulation RNG stream.
export function hash2d(x, y, seed = 2000) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(normalizeSeed(seed), 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function createRng(seed) {
  const normalized = normalizeSeed(seed);
  const next = mulberry32(normalized);
  return {
    seed: normalized,
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => Math.floor(min + (max - min + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    fork: (salt) => createRng((normalized ^ hashString(String(salt))) >>> 0),
  };
}

// Seeded shuffle (Fisher–Yates) returning a new array.
export function shuffled(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
