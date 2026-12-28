// Zone growth: empty zoned tiles become buildings when they have road access,
// power, (water for dense) and enough RCI demand. Deterministic per seed/month.
import { tileAt, inMap, idx, pushEvent } from './state.js';
import { ZONE_INFO, ZONE } from './catalog.js';
import { computePower } from './power.js';
import { computeWater, isTileWatered } from './water.js';
import { updateDemand } from './demand.js';
import { isTilePowered } from './power.js';
import { createRng, hash2d, shuffled } from './rng.js';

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

export function eligibleForGrowth(state, x, y) {
  if (!inMap(state, x, y)) return { ok: false, reason: 'out-of-bounds' };
  const tile = tileAt(state, x, y);
  if (!tile.zone) return { ok: false, reason: 'unzoned' };
  if (tile.building != null) return { ok: false, reason: 'occupied' };
  if (state.terrain.water[idx(state, x, y)]) return { ok: false, reason: 'water' };
  const info = ZONE_INFO[tile.zone];
  if (!info) return { ok: false, reason: 'bad-zone' };
  if (!roadWithin(state, x, y, 2)) return { ok: false, reason: 'no-road' };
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
    variant: Math.floor(hash2d(x * 7, y * 11, state.seed + 3407) * 16),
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
      completed++;
      pushEvent(state, 'completed', `${b.name} opens its doors.`, { buildingId: b.id });
    }
  }
  return completed;
}

// One month of growth using the current derived caches and demand.
export function growOnce(state, { max = MAX_GROWTH_PER_MONTH } = {}) {
  const rng = createRng(`${state.seed}:growth:${state.monthIndex}`);
  const candidates = [];
  for (let y = 0; y < state.size; y++) for (let x = 0; x < state.size; x++) {
    const t = tileAt(state, x, y);
    if (t.zone && t.building == null) candidates.push({ x, y });
  }
  const ordered = shuffled(candidates, rng);
  const placed = [];
  for (const { x, y } of ordered) {
    if (placed.length >= max) break;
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
    updateDemand(state);
  }
  const completed = progressConstruction(state);
  const res = growOnce(state, { max });
  if (res.placed > 0) pushEvent(state, 'growth', `${res.placed} new project${res.placed === 1 ? '' : 's'} started construction.`);
  return { completed, ...res };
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
