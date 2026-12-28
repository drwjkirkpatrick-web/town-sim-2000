// Zone growth: empty zoned tiles become buildings when they have road access,
// power, (water for dense) and enough RCI demand. Deterministic per seed/month.
import { tileAt, inMap, idx, pushEvent } from './state.js';
import { ZONE_INFO, ZONE } from './catalog.js';
import { computePower } from './power.js';
import { computeWater, isTileWatered } from './water.js';
import { updateDemand } from './demand.js';
import { computeFields } from './fields.js';
import { isTilePowered } from './power.js';
import { createRng, hash2d, shuffled } from './rng.js';
import { BUILDING_VARIETIES } from './variety.js';

export const MAX_GROWTH_PER_MONTH = 24;
export const GROWTH_MIN_DEMAND = { light: 8, dense: 20 };

export const BUILDING_NAMES = {
  R: ['Maple Cottage', 'Cedar House', 'Oak Bungalow', 'Pine Row', 'Elm Cottage', 'Rosewood', 'Hillside Home', 'Sunset Lodge', 'Willow House', 'Brookside'],
  C: ['Corner Store', 'The Blue Café', 'Hardware & Co.', 'Bookshop', 'Deli', 'Flower Stall', 'Corner Bakery', 'City Market', 'Print Shop', 'Record Store'],
  I: ['Machine Works', 'Cannery', 'Box Factory', 'Foundry', 'Warehouse', 'Brickworks', 'Tool & Die', 'Mill No. 2', 'Cold Storage', 'Textile Mill'],
};

export function roadWithin(state, x, y, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const nx = x + dx, ny = y + dy;
    if (!inMap(state, nx, ny)) continue;
    if (tileAt(state, nx, ny).road) return true;
  }
  return false;
}

// A rail station within three tiles gives a zone commute access even without
// a road on its doorstep (transit-oriented development).
export function stationWithin(state, x, y, radius = 3) {
  for (const b of state.buildings) {
    if (b.kind !== 'rail-station' || b.abandoned) continue;
    const cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
    if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) <= radius) return true;
  }
  return false;
}

export function eligibleForGrowth(state, x, y) {
  if (!inMap(state, x, y)) return { ok: false, reason: 'out-of-bounds' };
  const tile = tileAt(state, x, y);
  if (!tile.zone) return { ok: false, reason: 'unzoned' };
  if (tile.building != null) return { ok: false, reason: 'occupied' };
  if (state.terrain.water[idx(state, x, y)]) return { ok: false, reason: 'water' };
  const info = ZONE_INFO[tile.zone];
  if (!info) return { ok: false, reason: 'bad-zone' };
  if (!roadWithin(state, x, y, 2) && !stationWithin(state, x, y, 3)) return { ok: false, reason: 'no-road' };
  if (!isTilePowered(state, x, y)) return { ok: false, reason: 'no-power' };
  if (tile.dense && !isTileWatered(state, x, y)) return { ok: false, reason: 'no-water' };
  const demand = state.demand?.[info.key] ?? 0;
  const min = tile.dense ? GROWTH_MIN_DEMAND.dense : GROWTH_MIN_DEMAND.light;
  if (demand < min) return { ok: false, reason: 'no-demand', demand };
  return { ok: true, type: info.key, dense: !!tile.dense, demand };
}

function nameFor(state, type, x, y) {
  const list = BUILDING_NAMES[type];
  const h = hash2d(x * 13 + type.charCodeAt(0), y * 17 - state.monthIndex, state.seed + 3301);
  return list[Math.floor(h * list.length) % list.length];
}

function makeGrowthBuilding(state, x, y, type, dense, h) {
  const tile = tileAt(state, x, y);
  const id = state.nextBuildingId++;
  const kind = type; // R / C / I
  let popCapacity = 0, jobCapacity = 0, level = dense ? 2 : 1;
  if (type === 'R') popCapacity = dense ? 14 + Math.floor(h * 7) : 5 + Math.floor(h * 4);
  else if (type === 'C') jobCapacity = dense ? 10 + Math.floor(h * 7) : 3 + Math.floor(h * 3);
  else jobCapacity = dense ? 16 + Math.floor(h * 9) : 6 + Math.floor(h * 5);
  const b = {
    id, kind, type, name: nameFor(state, type, x, y), x, y, w: 1, h: 1,
    variant: Math.floor(hash2d(x * 7, y * 11, state.seed + 3407) * BUILDING_VARIETIES) % BUILDING_VARIETIES,
    level, residents: 0, jobs: 0, popCapacity, jobCapacity, capacity: 0,
    builtMonth: state.monthIndex,
    construction: dense ? 2 : 1,
    abandoned: false,
    powered: true, watered: !!dense, hasRoad: true, railServed: false,
    source: 'growth', output: 0, upkeep: 0, radius: 0, serviceZone: null, pollution: 0,
    family: type === 'R' ? 'house' : type === 'C' ? 'shop' : 'factory',
  };
  tile.building = id;
  tile.zone = type === 'R' ? ZONE.R : type === 'C' ? ZONE.C : ZONE.I;
  state.terrain.tree[idx(state, x, y)] = 0;
  state.buildings.push(b);
  pushEvent(state, 'groundbreaking', `${b.name} breaks ground.`, { buildingId: b.id });
  return b;
}

export function progressConstruction(state) {
  let completed = 0;
  for (const b of state.buildings) {
    if (b.abandoned) continue;
    if (!b.construction || b.construction <= 0) continue;
    b.construction -= 1;
    if (b.construction <= 0) {
      b.construction = 0;
      if (b.popCapacity) b.residents = b.popCapacity;
      if (b.jobCapacity) b.jobs = b.jobCapacity;
      b.unhappyMonths = 0;
      completed++;
      pushEvent(state, 'completed', `${b.name} opens its doors.`, { buildingId: b.id });
    }
  }
  return completed;
}

export const BLOCK_NAMES = {
  R: ['Cedar Court', 'Parkview Apartments', 'The Willows', 'Lakeview Towers', 'Elm Court', 'Riverview House'],
  C: ['Meridian House', 'Commerce Plaza', 'The Exchange', 'Harbor Offices', 'Ledger Building', 'Market Square'],
  I: ['Steel Works', 'Mill No. 2', 'Atlas Foundry', 'Harbor Refinery', 'Union Works', 'Great Lakes Plant'],
};

export function canGrowDenseBlock(state, x, y) {
  const zone = tileAt(state, x, y)?.zone;
  if (!zone || !tileAt(state, x, y).dense) return { ok: false, reason: 'not-dense' };
  const info = ZONE_INFO[zone];
  if (!info) return { ok: false, reason: 'bad-zone' };
  if (!inMap(state, x + 1, y + 1)) return { ok: false, reason: 'out-of-bounds' };
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const tx = x + dx, ty = y + dy;
    const tile = tileAt(state, tx, ty);
    if (!tile || tile.zone !== zone || !tile.dense || tile.building != null) return { ok: false, reason: 'not-clear-dense' };
    if (state.terrain.water[idx(state, tx, ty)]) return { ok: false, reason: 'water' };
    if (!roadWithin(state, tx, ty, 2)) return { ok: false, reason: 'no-road' };
    if (!isTilePowered(state, tx, ty)) return { ok: false, reason: 'no-power' };
    if (!isTileWatered(state, tx, ty)) return { ok: false, reason: 'no-water' };
  }
  const demand = state.demand?.[info.key] ?? 0;
  if (demand < 30) return { ok: false, reason: 'no-demand', demand };
  if ((state.stats?.landValue ?? 50) < 52) return { ok: false, reason: 'low-land-value' };
  return { ok: true, type: info.key, demand };
}

function makeDenseBlock(state, x, y, type, h) {
  const id = state.nextBuildingId++;
  const names = BLOCK_NAMES[type];
  let popCapacity = 0, jobCapacity = 0;
  if (type === 'R') popCapacity = 34 + Math.floor(h * 20);
  else if (type === 'C') jobCapacity = 26 + Math.floor(h * 18);
  else jobCapacity = 40 + Math.floor(h * 25);
  const b = {
    id, kind: type, type, name: names[Math.floor(hash2d(x * 5 + 2, y * 7 - 1, state.seed + 3711) * names.length) % names.length],
    x, y, w: 2, h: 2, variant: Math.floor(hash2d(x * 11, y * 13, state.seed + 3727) * BUILDING_VARIETIES) % BUILDING_VARIETIES,
    level: 3, residents: 0, jobs: 0, popCapacity, jobCapacity, capacity: 0,
    builtMonth: state.monthIndex, construction: 3, abandoned: false,
    powered: true, watered: true, hasRoad: true, railServed: false,
    source: 'growth', output: 0, upkeep: 0, radius: 0, serviceZone: null, pollution: 0,
    family: type === 'R' ? 'block' : type === 'C' ? 'block' : 'complex', unhappyMonths: 0,
  };
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const tile = tileAt(state, x + dx, y + dy);
    tile.building = id;
    state.terrain.tree[idx(state, x + dx, y + dy)] = 0;
  }
  state.buildings.push(b);
  pushEvent(state, 'groundbreaking', `${b.name} breaks ground — a landmark for the district.`, { buildingId: b.id });
  return b;
}

// Abandoned buildings: six consecutive months without power (or water for a
// dense district) empties a building and darkens it on the map.
export function updateAbandonment(state) {
  let changed = 0;
  for (const b of state.buildings) {
    if (b.source !== 'growth' || b.abandoned || (b.construction || 0) > 0) continue;
    const tile = tileAt(state, b.x, b.y);
    const needsWater = !!tile?.dense;
    const unhappy = !b.powered || (needsWater && !b.watered);
    if (unhappy) b.unhappyMonths = (b.unhappyMonths || 0) + 1;
    else b.unhappyMonths = 0;
    if (b.unhappyMonths >= 6) {
      b.abandoned = true;
      b.residents = 0; b.jobs = 0;
      changed++;
      pushEvent(state, 'abandoned', `${b.name} stands abandoned after months without services.`, { buildingId: b.id });
    }
  }
  return changed;
}

// One month of growth using the current derived caches and demand.
export function growOnce(state, { max = MAX_GROWTH_PER_MONTH } = {}) {
  const rng = createRng(`${state.seed}:growth:${state.monthIndex}`);
  const candidates = [];
  for (let y = 0; y < state.size; y++) for (let x = 0; x < state.size; x++) {
    const t = tileAt(state, x, y);
    if (t.zone && t.building == null) candidates.push({ x, y });
  }
  // Find 2x2 landmark plots first and reserve every cell in them so the
  // block can't be fragmented by a 1x1 infill building.
  const cellToBlock = new Map();
  const blocks = new Set();
  for (const { x, y } of candidates) {
    const tile = tileAt(state, x, y);
    if (!tile.dense) continue;
    const check = canGrowDenseBlock(state, x, y);
    if (!check.ok) continue;
    const key = `${x},${y}`;
    blocks.add(key);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const ci = (y + dy) * state.size + (x + dx);
      if (!cellToBlock.has(ci)) cellToBlock.set(ci, key);
    }
  }
  const ordered = shuffled(candidates, rng);
  const placed = [];
  for (const { x, y } of ordered) {
    if (placed.length >= max) break;
    const tile = tileAt(state, x, y);
    if (tile.building != null) continue;
    if (tile.dense) {
      const blockKey = cellToBlock.get(y * state.size + x);
      if (blockKey) {
        if (blockKey !== `${x},${y}`) continue; // another cell owns this 2x2 plot
        const block = canGrowDenseBlock(state, x, y);
        if (block.ok) {
          const bp = Math.min(0.42, 0.12 + Math.max(0, block.demand) / 100 * 0.16);
          const broll = hash2d(x * 37 + state.monthIndex * 11, y * 41 - state.monthIndex * 5, state.seed + 2917);
          if (broll < bp) {
            const bh = hash2d(x * 17 + 3, y * 19 - 2, state.seed + state.monthIndex * 13 + 3733);
            placed.push(makeDenseBlock(state, x, y, block.type, bh));
          }
        }
        continue;
      }
    }
    const e = eligibleForGrowth(state, x, y);
    if (!e.ok) continue;
    const dense = e.dense;
    const p = Math.min(0.45, (dense ? 0.10 : 0.12) + Math.max(0, e.demand) / 100 * 0.18);
    const roll = hash2d(x * 29 + state.monthIndex * 7, y * 31 - state.monthIndex * 3, state.seed + 2711);
    if (roll >= p) continue;
    const h = hash2d(x * 3 + 1, y * 5 - 2, state.seed + state.monthIndex * 17 + 3511);
    const b = makeGrowthBuilding(state, x, y, e.type, dense, h);
    placed.push(b);
  }
  return { placed: placed.length, buildings: placed, candidates: candidates.length };
}

// Monthly orchestrator: refresh utilities + demand, finish construction, grow.
export function runGrowthTick(state, { max = MAX_GROWTH_PER_MONTH, skipRefresh = false } = {}) {
  if (!skipRefresh) {
    computePower(state);
    computeWater(state);
    computeFields(state);
    updateDemand(state);
  }
  const completed = progressConstruction(state);
  const abandoned = updateAbandonment(state);
  const res = growOnce(state, { max });
  if (res.placed > 0) pushEvent(state, 'growth', `${res.placed} new project${res.placed === 1 ? '' : 's'} started construction.`);
  return { completed, abandoned, ...res };
}

export function growthSummary(state) {
  let pending = 0, building = 0, emptyZoned = 0;
  for (const t of state.tiles) if (t.zone && t.building == null) emptyZoned++;
  for (const b of state.buildings) {
    if (b.source === 'growth' && b.construction > 0) pending++;
    else if (b.source === 'growth') building++;
  }
  return { pending, building, emptyZoned };
}
