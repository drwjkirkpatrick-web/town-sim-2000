// Small deterministic ambient simulation for rendering only: cars on road
// links, bird flocks and a slow day/night value. Never touches the city RNG.
import { TILE_W, TILE_H, HALF_W, HALF_H } from '../core/iso.js';
import { hash2d } from '../core/rng.js';
import { roadMask } from '../core/networks.js';

const CAR_COLORS = ['#d94a3a', '#e8dcc0', '#3f6fd4', '#f2c14e', '#4d8a4f', '#9a9da3', '#b05a9a'];
const DIRS = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];

export function ambientCars(state, time, { max = 70 } = {}) {
  const cars = [];
  const size = state.size;
  for (let y = 0; y < size && cars.length < max; y++) for (let x = 0; x < size && cars.length < max; x++) {
    const i = y * size + x;
    if (!state.tiles[i].road) continue;
    const h = hash2d(x, y, state.seed + 5101);
    const mask = roadMask(state, x, y);
    if (!mask) continue;
    // Each occupied road tile has a 70% chance of carrying a car.
    if (h > 0.70) continue;
    const choices = DIRS.filter(([bit]) => mask & bit);
    if (!choices.length) continue;
    const [bit, dx, dy] = choices[Math.floor(hash2d(x + 11, y - 7, state.seed + 5107) * choices.length) % choices.length];
    const dir = hash2d(x * 3, y * 5, state.seed + 5113) > 0.5 ? 1 : -1;
    const speed = 0.16 + hash2d(x - 3, y + 9, state.seed + 5119) * 0.12;
    let ph = (time * speed * dir + hash2d(x + 5, y + 2, state.seed + 5123)) % 1;
    if (ph < 0) ph += 1;
    const fx = x + dx * ph * 0.5, fy = y + dy * ph * 0.5;
    cars.push({ fx, fy, color: CAR_COLORS[Math.floor(hash2d(x + 2, y + 4, state.seed + 5129) * CAR_COLORS.length) % CAR_COLORS.length], horizontal: dx !== 0 });
  }
  return cars;
}

export function birdFlock(time, { count = 6, seed = 2000 } = {}) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const speed = 0.018 + (k % 3) * 0.006;
    const wx = ((time * speed + k * 0.17 + hash2d(k, 1, seed)) % 1) * 900 - 300;
    const wy = 120 + Math.sin(time * 0.2 + k) * 28 + k * 9;
    out.push({ x: wx, y: wy, flap: Math.sin(time * 6 + k * 1.7) });
  }
  return out;
}

export function dayNightFactor(time) {
  return 0.14 * (0.5 + 0.5 * Math.sin(time * 0.03 - 1.2));
}

export function fractionalTileToScreen(fx, fy, { size, rot = 0, elevation = 0 } = {}) {
  let u = fx, v = fy;
  const r = ((rot % 4) + 4) % 4;
  if (r === 1) { u = size - 1 - fy; v = fx; }
  else if (r === 2) { u = size - 1 - fx; v = size - 1 - fy; }
  else if (r === 3) { u = fy; v = size - 1 - fx; }
  return { x: (u - v) * HALF_W, y: (u + v) * HALF_H - elevation * 8 };
}
