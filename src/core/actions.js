// Validated player edits. Every function checks bounds, occupancy and price,
// pushes a one-step undo snapshot, charges the treasury and mutates the state.
import { ZONE, COSTS, zoneCost } from './catalog.js';
import { inMap, tileAt, idx, pushEvent } from './state.js';
import { upgradeBlockReason, upgradeCost } from './upgrades.js';

const ok = (cost = 0, extra = {}) => ({ ok: true, cost, changed: true, ...extra });
const no = (reason) => ({ ok: false, cost: 0, changed: false, reason });

export function canAfford(state, cost) { return state.money >= cost; }

export function logTransaction(state, amount, label, meta = {}) {
  state.ledger.entries.push({ monthIndex: state.monthIndex, amount, label, ...meta });
  if (state.ledger.entries.length > 240) state.ledger.entries.splice(0, state.ledger.entries.length - 240);
}

export function charge(state, amount, label, meta = {}) {
  if (amount === 0) return;
  state.money -= amount;
  logTransaction(state, -amount, label, meta);
}

function snapshot(state) {
  return {
    money: state.money,
    nextBuildingId: state.nextBuildingId,
    tiles: state.tiles.map(t => ({ ...t })),
    buildings: state.buildings.map(b => ({ ...b })),
    terrain: {
      height: new Uint8Array(state.terrain.height),
      water: new Uint8Array(state.terrain.water),
      tree: new Uint8Array(state.terrain.tree),
      beach: new Uint8Array(state.terrain.beach),
    },
    ledgerLen: state.ledger.entries.length,
  };
}

export function pushUndo(state) { state.undo = snapshot(state); }

export function undo(state) {
  const snap = state.undo;
  if (!snap) return false;
  state.money = snap.money;
  state.nextBuildingId = snap.nextBuildingId;
  state.tiles = snap.tiles;
  state.buildings = snap.buildings;
  state.terrain.height = snap.terrain.height;
  state.terrain.water = snap.terrain.water;
  state.terrain.tree = snap.terrain.tree;
  state.terrain.beach = snap.terrain.beach;
  state.ledger.entries.length = Math.min(state.ledger.entries.length, snap.ledgerLen);
  state.undo = null;
  return true;
}

export function removeBuilding(state, building) {
  if (!building) return;
  for (let y = building.y; y < building.y + building.h; y++) {
    for (let x = building.x; x < building.x + building.w; x++) {
      const t = tileAt(state, x, y);
      if (t && t.building === building.id) t.building = null;
    }
  }
  state.buildings = state.buildings.filter(b => b.id !== building.id);
}

// ---- Zones ---------------------------------------------------------------
export function setZone(state, x, y, zone, dense = false) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  if (![ZONE.NONE, ZONE.R, ZONE.C, ZONE.I].includes(zone)) return no('bad-zone');
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  if (state.terrain.water[i]) return no('water');
  if (t.building != null) return no('occupied');
  if (t.zone === zone && (zone === ZONE.NONE || t.dense === !!dense)) {
    return { ok: true, cost: 0, changed: false, noop: true };
  }
  const cost = zoneCost(zone, dense);
  if (!canAfford(state, cost)) return no('no-money');
  pushUndo(state);
  if (zone !== ZONE.NONE) state.terrain.tree[i] = 0;
  t.zone = zone;
  t.dense = zone === ZONE.NONE ? false : !!dense;
  charge(state, cost, zone === ZONE.NONE ? 'De-zone' : 'Zone land', { x, y });
  return ok(cost, { zone });
}

export function dezone(state, x, y) { return setZone(state, x, y, ZONE.NONE, false); }

// ---- Networks --------------------------------------------------------------
export function placeRoad(state, x, y) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  if (t.building != null) return no('occupied');
  if (t.road) return { ok: true, cost: 0, changed: false, noop: true };
  const water = !!state.terrain.water[i];
  const cost = COSTS.road + (water ? COSTS.roadBridge : 0);
  if (!canAfford(state, cost)) return no('no-money');
  pushUndo(state);
  t.road = true;
  t.bridge = water;
  state.terrain.tree[i] = 0;
  charge(state, cost, water ? 'Bridge deck' : 'Road', { x, y });
  return ok(cost, { bridge: water });
}

export function placeRail(state, x, y) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  if (t.building != null) return no('occupied');
  if (t.rail) return { ok: true, cost: 0, changed: false, noop: true };
  const water = !!state.terrain.water[i];
  const cost = COSTS.rail + (water ? COSTS.railBridge : 0);
  if (!canAfford(state, cost)) return no('no-money');
  pushUndo(state);
  t.rail = true;
  t.bridge = water;
  state.terrain.tree[i] = 0;
  charge(state, cost, water ? 'Rail bridge' : 'Rail', { x, y });
  return ok(cost, { bridge: water });
}

export function placeWire(state, x, y) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  if (t.wire) return { ok: true, cost: 0, changed: false, noop: true };
  if (!canAfford(state, COSTS.wire)) return no('no-money');
  pushUndo(state);
  t.wire = true;
  state.terrain.tree[i] = 0;
  charge(state, COSTS.wire, 'Power line', { x, y });
  return ok(COSTS.wire);
}

export function placePipe(state, x, y) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  const i = idx(state, x, y);
  if (state.terrain.water[i]) return no('water');
  const t = tileAt(state, x, y);
  if (t.pipe) return { ok: true, cost: 0, changed: false, noop: true };
  if (!canAfford(state, COSTS.pipe)) return no('no-money');
  pushUndo(state);
  t.pipe = true;
  charge(state, COSTS.pipe, 'Water pipe', { x, y });
  return ok(COSTS.pipe);
}

// ---- Bulldozer -------------------------------------------------------------
export function bulldozeTile(state, x, y) {
  if (!inMap(state, x, y)) return no('out-of-bounds');
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  const hasTree = !!state.terrain.tree[i];
  const hasAny = t.building != null || t.zone || t.road || t.rail || t.wire || t.pipe || t.landmark || hasTree;
  if (!hasAny) return { ok: true, cost: 0, changed: false, noop: true };
  const building = t.building != null ? state.buildings.find(b => b.id === t.building) : null;
  const units = building ? building.w * building.h : 1;
  const cost = COSTS.bulldoze * units;
  if (!canAfford(state, cost)) return no('no-money');
  pushUndo(state);
  let removedBuilding = null;
  if (building) { removedBuilding = building; removeBuilding(state, building); }
  t.zone = ZONE.NONE; t.dense = false;
  t.road = false; t.rail = false; t.wire = false; t.pipe = false; t.bridge = false; t.landmark = null;
  state.terrain.tree[i] = 0;
  charge(state, cost, 'Bulldozer', { x, y });
  return ok(cost, { removedBuilding });
}

// ---- Terrain editing primitives -------------------------------------------
function terrainEditable(state, x, y) {
  if (!inMap(state, x, y)) return { error: 'out-of-bounds' };
  const t = tileAt(state, x, y);
  const i = idx(state, x, y);
  if (state.terrain.water[i]) return { error: 'water' };
  if (t.building != null) return { error: 'occupied' };
  if (t.road || t.rail) return { error: 'paved' };
  if (t.landmark) return { error: 'landmark' };
  return { t, i };
}

export function raiseTile(state, x, y) {
  const e = terrainEditable(state, x, y);
  if (e.error) return no(e.error);
  if (state.terrain.height[e.i] >= 7) return no('max-height');
  if (!canAfford(state, COSTS.raise)) return no('no-money');
  pushUndo(state);
  state.terrain.height[e.i]++;
  state.terrain.beach[e.i] = 0;
  charge(state, COSTS.raise, 'Raise terrain', { x, y });
  return ok(COSTS.raise, { height: state.terrain.height[e.i] });
}

export function lowerTile(state, x, y) {
  const e = terrainEditable(state, x, y);
  if (e.error) return no(e.error);
  if (state.terrain.height[e.i] <= 0) return no('min-height');
  if (!canAfford(state, COSTS.lower)) return no('no-money');
  pushUndo(state);
  state.terrain.height[e.i]--;
  charge(state, COSTS.lower, 'Lower terrain', { x, y });
  return ok(COSTS.lower, { height: state.terrain.height[e.i] });
}

export function plantTree(state, x, y) {
  const e = terrainEditable(state, x, y);
  if (e.error) return no(e.error);
  if (e.t.zone) return no('zoned');
  if (state.terrain.tree[e.i]) return { ok: true, cost: 0, changed: false, noop: true };
  if (!canAfford(state, COSTS.tree)) return no('no-money');
  pushUndo(state);
  state.terrain.tree[e.i] = 1;
  state.terrain.beach[e.i] = 0;
  charge(state, COSTS.tree, 'Plant trees', { x, y });
  return ok(COSTS.tree);
}

export function placeWater(state, x, y) {
  const e = terrainEditable(state, x, y);
  if (e.error) return no(e.error);
  if (e.t.zone || e.t.wire || e.t.pipe) return no('in-use');
  if (state.terrain.height[e.i] !== 0) return no('needs-level-ground');
  if (!canAfford(state, COSTS.water)) return no('no-money');
  pushUndo(state);
  state.terrain.water[e.i] = 1;
  state.terrain.height[e.i] = 0;
  state.terrain.tree[e.i] = 0;
  state.terrain.beach[e.i] = 0;
  // Refresh beaches around the new shoreline.
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if (!inMap(state, nx, ny)) continue;
    const ni = idx(state, nx, ny);
    if (state.terrain.water[ni] || state.terrain.height[ni] > 1) continue;
    let touches = false;
    for (let ey = -1; ey <= 1 && !touches; ey++) for (let ex = -1; ex <= 1; ex++) {
      if (inMap(state, nx + ex, ny + ey) && state.terrain.water[idx(state, nx + ex, ny + ey)]) { touches = true; break; }
    }
    if (touches) state.terrain.beach[ni] = 1;
  }
  charge(state, COSTS.water, 'Place water', { x, y });
  return ok(COSTS.water);
}

// ---- Generic building placement (services, plants, stations) ---------------
// `spec` carries kind/type/name/w/h/cost and optional metadata (output, upkeep,
// radius, zone, pollution). The caller decides whether it is a plant or service.
export function placeBuilding(state, spec, x, y) {
  const w = spec.w || 1, h = spec.h || 1;
  if (!inMap(state, x, y) || !inMap(state, x + w - 1, y + h - 1)) return no('out-of-bounds');
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const t = tileAt(state, xx, yy);
      const i = idx(state, xx, yy);
      if (state.terrain.water[i]) return no('water');
      if (state.terrain.beach[i]) return no('beach');
      if (t.building != null) return no('occupied');
      if (t.road || t.rail || t.landmark) return no('paved');
    }
  }
  const cost = spec.cost || 0;
  if (!canAfford(state, cost)) return no('no-money');
  pushUndo(state);
  const building = {
    id: state.nextBuildingId++,
    kind: spec.kind,
    type: spec.type || 'service',
    name: spec.name || spec.kind,
    x, y, w, h,
    variant: spec.variant || 0,
    level: spec.level || 1,
    residents: 0, jobs: 0, capacity: spec.capacity || 0,
    builtMonth: state.monthIndex,
    construction: spec.construction || 0,
    abandoned: false,
    powered: false, watered: false, hasRoad: false, railServed: false,
    source: spec.source || spec.id || spec.kind,
    output: spec.output || 0,
    upkeep: spec.upkeep || 0,
    radius: spec.radius || 0,
    serviceZone: spec.zone || null,
    pollution: spec.pollution || 0,
  };
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      const t = tileAt(state, xx, yy);
      const i = idx(state, xx, yy);
      t.building = building.id;
      t.zone = ZONE.NONE; t.dense = false;
      state.terrain.tree[i] = 0;
    }
  }
  state.buildings.push(building);
  charge(state, cost, `Build ${building.name}`, { x, y, buildingId: building.id });
  pushEvent(state, 'build', `${building.name} opened.`, { buildingId: building.id });
  return ok(cost, { building });
}

export function buildingAt(state, x, y) {
  const t = tileAt(state, x, y);
  if (!t || t.building == null) return null;
  return state.buildings.find(b => b.id === t.building) || null;
}

// ---- Building upgrades -----------------------------------------------------
// One paid renovation per building: raises capacity/output/coverage and flips
// the art to the gilded upgraded variant. Recalculate power/water/fields via
// refreshUtilities() after calling this.
export function upgradeBuilding(state, b) {
  const reason = upgradeBlockReason(state, b);
  if (reason) return no(reason);
  const cost = upgradeCost(b);
  if (!canAfford(state, cost)) return { ok: false, cost, changed: false, reason: 'no-money' };
  pushUndo(state);
  b.upgraded = 1;
  if (b.type === 'R' && b.popCapacity) {
    b.popCapacity = Math.round(b.popCapacity * 1.6);
  } else if ((b.type === 'C' || b.type === 'I') && b.jobCapacity) {
    b.jobCapacity = Math.round(b.jobCapacity * 1.6);
  }
  if (b.kind === 'plant') {
    b.output = Math.round((b.output || 0) * 1.5);
    b.pollution = Math.round((b.pollution || 0) * 0.8);
    b.upkeep = Math.round((b.upkeep || 0) * 1.25);
  } else if (b.kind === 'pump' || b.kind === 'water-tower') {
    b.capacity = Math.round((b.capacity || 0) * 1.5);
    b.upkeep = Math.round((b.upkeep || 0) * 1.25);
  } else if (b.radius) {
    b.radius = Math.round(b.radius * 1.35) + 1;
    b.upkeep = Math.round((b.upkeep || 0) * 1.35);
  }
  charge(state, cost, `Upgrade ${b.name}`, { x: b.x, y: b.y, buildingId: b.id });
  pushEvent(state, 'upgrade', `${b.name} was upgraded — improved for the next chapter.`, { buildingId: b.id });
  return ok(cost, { building: b });
}

// Convenience: apply a simple single-tile action by tool id. Used by the
// pointer/tool dispatcher and integration tests.
export function applyToolAt(state, tool, x, y, opts = {}) {
  switch (tool) {
    case 'bulldoze': return bulldozeTile(state, x, y);
    case 'zone-r': return setZone(state, x, y, ZONE.R, !!opts.dense);
    case 'zone-c': return setZone(state, x, y, ZONE.C, !!opts.dense);
    case 'zone-i': return setZone(state, x, y, ZONE.I, !!opts.dense);
    case 'road': return placeRoad(state, x, y);
    case 'rail': return placeRail(state, x, y);
    case 'wire': return placeWire(state, x, y);
    case 'pipe': return placePipe(state, x, y);
    case 'raise': return raiseTile(state, x, y);
    case 'lower': return lowerTile(state, x, y);
    case 'tree': return plantTree(state, x, y);
    case 'water-tool': return placeWater(state, x, y);
    default: return no('unknown-tool');
  }
}
