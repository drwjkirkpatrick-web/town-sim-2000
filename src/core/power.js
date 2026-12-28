// Power network: plants produce, wires carry, neighbours consume. The grid is
// recomputed from tiles and buildings so saved games never hold stale power.
import { tileAt, idx, inMap, setDerived } from './state.js';

export const WIRE_LOAD = 0.5;
export const DIRS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function powerDemandForBuilding(b) {
  if (!b) return 0;
  if (b.type === 'plant' || b.kind === 'plant') return 0;
  switch (b.kind) {
    case 'pump': return 8;
    case 'water-tower': return 3;
    case 'rail-station': return 6;
    case 'park': return 1;
    case 'police': case 'fire': return 6;
    case 'school': return 8;
    case 'hospital': return 12;
    case 'stadium': return 18;
    default: break;
  }
  const lvl = Math.max(1, b.level || 1);
  const big = (b.w || 1) * (b.h || 1) > 1 ? 4 : 0;
  if (b.type === 'R' || b.kind === 'R') return 2 + lvl * 2 + big;
  if (b.type === 'C' || b.kind === 'C') return 4 + lvl * 3 + big;
  if (b.type === 'I' || b.kind === 'I') return 7 + lvl * 4 + big;
  return 3 + lvl;
}

export function computePower(state) {
  const size = state.size, n = size * size;
  const active = new Uint8Array(n); // plant tiles + wires connected to plants
  const plantTile = new Uint8Array(n);
  const queue = [];
  let capacity = 0, plantCount = 0;
  for (const b of state.buildings) {
    if (b.type === 'plant' || b.kind === 'plant') {
      capacity += Number(b.output) || 0;
      plantCount++;
      for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
        if (!inMap(state, xx, yy)) continue;
        const i = yy * size + xx;
        plantTile[i] = 1;
        if (!active[i]) { active[i] = 1; queue.push(i); }
      }
    }
  }
  // Flood through wires from every plant tile.
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % size, y = Math.floor(i / size);
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const ni = ny * size + nx;
      if (active[ni]) continue;
      if (!state.tiles[ni].wire) continue;
      active[ni] = 1;
      queue.push(ni);
    }
  }
  // A tile is grid-connected if it is plant/wire or touches one orthogonally.
  const tileGrid = new Uint8Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (active[i]) { tileGrid[i] = 1; continue; }
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (active[ny * size + nx]) { tileGrid[i] = 1; break; }
    }
  }
  let load = 0, wireCount = 0;
  for (let i = 0; i < n; i++) if (state.tiles[i].wire) { wireCount++; if (active[i]) load += WIRE_LOAD; }
  for (const b of state.buildings) {
    if (b.type === 'plant' || b.kind === 'plant') continue;
    load += powerDemandForBuilding(b);
  }
  if (state.ordinances?.energyConservation) capacity = Math.round(capacity * 1.10);
  const shortage = load > capacity + 1e-9;
  for (const b of state.buildings) {
    if (b.type === 'plant' || b.kind === 'plant') { b.powered = true; continue; }
    let grid = false;
    for (let yy = b.y; yy < b.y + b.h && !grid; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
      if (inMap(state, xx, yy) && tileGrid[yy * size + xx]) { grid = true; break; }
    }
    b.powered = grid && !shortage;
  }
  const pct = capacity > 0 ? Math.round((load / capacity) * 100) : 0;
  const result = {
    capacity, load: Math.round(load * 10) / 10, pct, shortage,
    plantCount, wireCount, tileGrid, active, plantTile,
  };
  setDerived(state, '_power', result);
  if (!state.stats) state.stats = {};
  state.stats.powerCapacity = capacity;
  state.stats.powerLoad = result.load;
  state.stats.powerPct = pct;
  state.stats.powerShortage = shortage;
  return result;
}

export function getPower(state) {
  if (!state._power) computePower(state);
  return state._power;
}

export function isTilePowered(state, x, y) {
  if (!inMap(state, x, y)) return false;
  const p = getPower(state);
  return !!p.tileGrid[idx(state, x, y)] && !p.shortage;
}

export function buildingPowered(state, b) {
  if (!b) return false;
  if (b.type === 'plant' || b.kind === 'plant') return true;
  return !!b.powered;
}
