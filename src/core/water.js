// Waterworks: powered pumps and towers feed a pipe flood-fill; buildings need
// to sit on or next to the mains. Everything is derived from tiles + buildings.
import { tileAt, idx, inMap, setDerived } from './state.js';
import { getPower } from './power.js';

export const DIRS8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
export const WATER_KINDS = new Set(['pump', 'water-tower']);

export function isNearWater(state, x, y, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const nx = x + dx, ny = y + dy;
    if (inMap(state, nx, ny) && state.terrain.water[idx(state, nx, ny)]) return true;
  }
  return false;
}

export function waterDemandForBuilding(b) {
  if (!b) return 0;
  if (b.type === 'plant' || b.kind === 'plant') return 0;
  switch (b.kind) {
    case 'pump': case 'water-tower': return 0;
    case 'park': return 1;
    case 'police': case 'fire': return 4;
    case 'school': return 5;
    case 'hospital': return 8;
    case 'stadium': return 10;
    case 'rail-station': return 2;
    default: break;
  }
  const lvl = Math.max(1, b.level || 1);
  const big = (b.w || 1) * (b.h || 1) > 1 ? 2 : 0;
  if (b.type === 'R' || b.kind === 'R') return 1 + lvl + big;
  if (b.type === 'C' || b.kind === 'C') return 2 + lvl + big;
  if (b.type === 'I' || b.kind === 'I') return 3 + lvl * 2 + big;
  return 2 + lvl;
}

export function computeWater(state) {
  // Pumps only work when the power grid is live, so keep power fresh first.
  const power = getPower(state);
  const size = state.size, n = size * size;
  const active = new Uint8Array(n); // powered water buildings + connected pipes
  const queue = [];
  let capacity = 0, pumpCount = 0;
  for (const b of state.buildings) {
    if (!WATER_KINDS.has(b.kind)) continue;
    const powered = (b.kind === 'pump' || b.kind === 'water-tower') ? !!b.powered : true;
    if (!powered) continue;
    capacity += Number(b.capacity) || 0;
    if (b.kind === 'pump') pumpCount++;
    for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
      if (!inMap(state, xx, yy)) continue;
      const i = yy * size + xx;
      if (!active[i]) { active[i] = 1; queue.push(i); }
    }
  }
  // Flood through pipes from every active pump/tower tile.
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % size, y = Math.floor(i / size);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const ni = ny * size + nx;
      if (active[ni] || !state.tiles[ni].pipe) continue;
      active[ni] = 1; queue.push(ni);
    }
  }
  // Mains supply their own tile and all eight neighbours.
  const tileGrid = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (active[i]) tileGrid[i] = 1;
  for (let i = 0; i < n; i++) {
    if (!active[i]) continue;
    const x = i % size, y = Math.floor(i / size);
    for (const [dx, dy] of DIRS8) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size) tileGrid[ny * size + nx] = 1;
    }
  }
  let load = 0, pipeCount = 0, activePipes = 0;
  for (let i = 0; i < n; i++) if (state.tiles[i].pipe) { pipeCount++; if (active[i]) activePipes++; }
  for (const b of state.buildings) {
    if (WATER_KINDS.has(b.kind) || b.type === 'plant' || b.kind === 'plant') continue;
    load += waterDemandForBuilding(b);
  }
  const shortage = load > capacity + 1e-9;
  for (const b of state.buildings) {
    if (WATER_KINDS.has(b.kind)) { b.watered = true; continue; }
    let grid = false;
    for (let yy = b.y; yy < b.y + b.h && !grid; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
      if (inMap(state, xx, yy) && tileGrid[yy * size + xx]) { grid = true; break; }
    }
    b.watered = grid && !shortage;
  }
  const pct = capacity > 0 ? Math.round((load / capacity) * 100) : 0;
  const result = {
    capacity, load: Math.round(load * 100) / 100, pct, shortage,
    pumpCount, pipeCount, activePipes, tileGrid, active,
  };
  setDerived(state, '_water', result);
  if (!state.stats) state.stats = {};
  state.stats.waterCapacity = capacity;
  state.stats.waterLoad = result.load;
  state.stats.waterPct = pct;
  state.stats.waterShortage = shortage;
  return result;
}

export function getWater(state) {
  if (!state._water) computeWater(state);
  return state._water;
}

export function isTileWatered(state, x, y) {
  if (!inMap(state, x, y)) return false;
  const w = getWater(state);
  return !!w.tileGrid[idx(state, x, y)] && !w.shortage;
}

export function buildingWatered(state, b) {
  if (!b) return false;
  if (WATER_KINDS.has(b.kind)) return true;
  return !!b.watered;
}
