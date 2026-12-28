// Network helpers for roads, rails, power lines and water pipes. Connectivity
// is recomputed from tiles on demand so saves never contain stale masks.
import { tileAt, idx, inMap } from './state.js';

// Bit order: N (y-1) = 1, E (x+1) = 2, S (y+1) = 4, W (x-1) = 8.
export const DIRS = [
  { bit: 1, dx: 0, dy: -1, key: 'N' },
  { bit: 2, dx: 1, dy: 0, key: 'E' },
  { bit: 4, dx: 0, dy: 1, key: 'S' },
  { bit: 8, dx: -1, dy: 0, key: 'W' },
];

export function maskFor(state, x, y, prop) {
  if (!inMap(state, x, y)) return 0;
  let mask = 0;
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (inMap(state, nx, ny) && tileAt(state, nx, ny)[prop]) mask |= d.bit;
  }
  return mask;
}
export function roadMask(state, x, y) { return maskFor(state, x, y, 'road'); }
export function railMask(state, x, y) { return maskFor(state, x, y, 'rail'); }
export function wireMask(state, x, y) { return maskFor(state, x, y, 'wire'); }
export function pipeMask(state, x, y) { return maskFor(state, x, y, 'pipe'); }

export function countMaskBits(mask) {
  let n = 0;
  for (const d of DIRS) if (mask & d.bit) n++;
  return n;
}

export function maskHas(mask, key) {
  const d = DIRS.find(v => v.key === key);
  return !!(d && (mask & d.bit));
}

// Flood fill over tiles with `prop` true. Accepts optional start filter.
export function connectedTiles(state, prop, isSeed, extraPassable = null) {
  const size = state.size;
  const seen = new Uint8Array(size * size);
  const queue = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = tileAt(state, x, y);
    if (t[prop] && isSeed(t, x, y)) { seen[idx(state, x, y)] = 1; queue.push([x, y]); }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, y] = queue[qi];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (!inMap(state, nx, ny)) continue;
      const ni = idx(state, nx, ny);
      if (seen[ni]) continue;
      const t = tileAt(state, nx, ny);
      const pass = (t[prop] && !(extraPassable && !extraPassable(t, nx, ny))) || (extraPassable && extraPassable(t, nx, ny));
      if (!pass) continue;
      seen[ni] = 1; queue.push([nx, ny]);
    }
  }
  return seen;
}

export function reachableFrom(state, prop, sources, passable = null) {
  const size = state.size;
  const seen = new Uint8Array(size * size);
  const queue = [];
  for (const [x, y] of sources) {
    if (!inMap(state, x, y)) continue;
    const i = idx(state, x, y);
    if (!seen[i]) { seen[i] = 1; queue.push([x, y]); }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const [x, y] = queue[qi];
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (!inMap(state, nx, ny)) continue;
      const ni = idx(state, nx, ny);
      if (seen[ni]) continue;
      const t = tileAt(state, nx, ny);
      const ok = prop ? t[prop] : passable?.(t, nx, ny);
      const allowed = passable ? passable(t, nx, ny) : !!t[prop];
      if (!allowed) continue;
      seen[ni] = 1; queue.push([nx, ny]);
    }
  }
  return seen;
}
