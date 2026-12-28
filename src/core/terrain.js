// Seeded landscape generator: a 64×64 tile region with a calm central basin,
// a southeast coast, rolling hills, sandy beaches and scattered woods.
// Pure data only — no canvas or DOM — so every seed is unit-testable.
import { createRng, hash2d } from './rng.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

export function noise2(x, y, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = smooth(x - x0), ty = smooth(y - y0);
  const a = hash2d(x0, y0, seed), b = hash2d(x0 + 1, y0, seed);
  const c = hash2d(x0, y0 + 1, seed), d = hash2d(x0 + 1, y0 + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

export function fbm(x, y, seed, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, y * freq, (seed + i * 1013) >>> 0) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function generateTerrain(seed = 2000, opts = {}) {
  const size = opts.size || 64;
  const rng = createRng((Number(seed) >>> 0) ^ 0x51f15e);
  const height = new Uint8Array(size * size);
  const water = new Uint8Array(size * size);
  const tree = new Uint8Array(size * size);
  const beach = new Uint8Array(size * size);
  const cx = opts.centerX ?? Math.floor(size * 0.40);
  const cy = opts.centerY ?? Math.floor(size * 0.42);
  const s = rng.seed;

  const idx = (x, y) => y * size + x;
  const rawWater = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      const inCore = dist < size * 0.18;
      const coastNoise = fbm(x / 17 + 7.3, y / 17 - 3.1, s + 71, 3);
      const dSE = (size - 1 - x) * 0.55 + (size - 1 - y) * 0.72;
      const score = dSE + (coastNoise - 0.5) * (size * 0.36);
      // A small inland pond sometimes appears in low-noise pockets.
      const pond = fbm(x / 9 - 11, y / 9 + 5, s + 211, 2);
      const isPond = !inCore && pond < 0.34 && dist > size * 0.29 && dist < size * 0.42;
      const isWater = !inCore && (score < size * 0.165 || isPond);
      rawWater.push(isWater);
    }
  }

  // Carve the pond decision into the map, then derive heights from the land.
  const waterMask = new Uint8Array(size * size);
  for (let i = 0; i < rawWater.length; i++) { water[i] = rawWater[i] ? 1 : 0; waterMask[i] = water[i]; }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = idx(x, y);
      if (water[i]) { height[i] = 0; continue; }
      const dist = Math.hypot(x - cx, y - cy);
      const hillNoise = fbm(x / 12 + 40.5, y / 12 - 12.2, s + 33, 4);
      const broad = fbm(x / 27 - 4, y / 27 + 8, s + 5, 3);
      let h = Math.max(0, (hillNoise - 0.44) * 11 + (broad - 0.48) * 7);
      // Flatten the founding basin so the first streets feel generous.
      const flat = dist <= size * 0.17 ? 1 : dist < size * 0.36 ? 1 - smooth((dist - size * 0.17) / (size * 0.19)) : 0;
      h *= (1 - 0.94 * flat);
      // Coastal cells rise gently into low cliffs.
      let nearWater = false;
      for (let dy = -1; dy <= 1 && !nearWater; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size && water[idx(nx, ny)]) { nearWater = true; break; }
      }
      if (nearWater) h = Math.min(2, h + 1);
      if (dist < size * 0.15) h = hash2d(x, y, s + 91) < 0.16 ? 1 : 0;
      height[i] = clamp(Math.round(h), 0, 7);
      if (height[i] <= 1 && nearWater) { beach[i] = 1; height[i] = 0; }
    }
  }

  // A small guaranteed beach strip: land cells touching water become sand when low.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = idx(x, y);
    if (water[i] || beach[i]) continue;
    let touches = false;
    for (let dy = -1; dy <= 1 && !touches; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size && water[idx(nx, ny)]) { touches = true; break; }
    }
    if (touches && height[i] <= 1) beach[i] = 1;
  }

  // Woods: dense on hills and near the shore, sparse in the founding basin.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = idx(x, y);
    if (water[i] || beach[i]) continue;
    const dist = Math.hypot(x - cx, y - cy);
    let p = 0.075 + height[i] * 0.025;
    if (dist > size * 0.22) p += 0.055;
    if (dist < size * 0.13) p *= 0.3;
    if (hash2d(x * 3 + 1, y * 3 - 2, s + 177) < p) tree[i] = 1;
  }

  let waterTiles = 0, treeTiles = 0, flatTiles = 0, maxHeight = 0;
  for (let i = 0; i < size * size; i++) {
    if (water[i]) waterTiles++;
    if (tree[i]) treeTiles++;
    if (!water[i] && height[i] <= 1 && !beach[i]) flatTiles++;
    if (height[i] > maxHeight) maxHeight = height[i];
  }
  // Guarantee a beach exists for seeds that happened to land awkwardly.
  if (!beach.some(v => v)) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = idx(x, y);
      if (!water[i] && height[i] === 0) { beach[i] = 1; return finish(); }
    }
  }

  function finish() {
    return {
      size, seed: s, center: { x: cx, y: cy },
      height, water, tree, beach,
      meta: { waterTiles, treeTiles, flatTiles, maxHeight, landTiles: size * size - waterTiles },
    };
  }
  return finish();
}

export function terrainIndex(terrain, x, y) { return y * terrain.size + x; }
export function isWater(terrain, x, y) { return x < 0 || y < 0 || x >= terrain.size || y >= terrain.size ? false : !!terrain.water[y * terrain.size + x]; }
export function isBeach(terrain, x, y) { return x < 0 || y < 0 || x >= terrain.size || y >= terrain.size ? false : !!terrain.beach[y * terrain.size + x]; }
export function isTree(terrain, x, y) { return x < 0 || y < 0 || x >= terrain.size || y >= terrain.size ? false : !!terrain.tree[y * terrain.size + x]; }
export function heightAt(terrain, x, y) {
  if (x < 0 || y < 0 || x >= terrain.size || y >= terrain.size) return -Infinity;
  return terrain.height[y * terrain.size + x];
}
export function isBuildable(terrain, x, y) {
  if (x < 0 || y < 0 || x >= terrain.size || y >= terrain.size) return false;
  const i = y * terrain.size + x;
  return !terrain.water[i] && !terrain.beach[i];
}
export function terrainToAscii(terrain) {
  const rows = [];
  for (let y = 0; y < terrain.size; y++) {
    let row = '';
    for (let x = 0; x < terrain.size; x++) {
      const i = y * terrain.size + x;
      row += terrain.water[i] ? '~' : terrain.tree[i] ? 'T' : terrain.beach[i] ? '.' : String(terrain.height[i]);
    }
    rows.push(row);
  }
  return rows.join('\n');
}
