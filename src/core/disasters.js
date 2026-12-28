// Disasters: building fires, emergency dispatch and the classic natural
// hazards (tornado, earthquake, flood, meteor). All randomness is injectable.
import { idx, inMap, pushEvent } from './state.js';
import { removeBuilding } from './actions.js';
import { getFields } from './fields.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dedupeFires = (fires) => {
  const seen = new Set();
  const out = [];
  for (const f of fires || []) { if (seen.has(f.buildingId)) continue; seen.add(f.buildingId); out.push(f); }
  return out;
};

// ---- Fire -----------------------------------------------------------------
export function igniteBuilding(state, b, { months = 3 } = {}) {
  if (!b) return null;
  state.fires = state.fires || [];
  const existing = state.fires.find(f => f.buildingId === b.id);
  if (existing) return existing;
  const fire = { x: b.x, y: b.y, buildingId: b.id, burn: months, suppressed: false };
  state.fires.push(fire);
  pushEvent(state, 'fire', `Fire reported at ${b.name}!`, { buildingId: b.id, x: b.x, y: b.y });
  return fire;
}

export function igniteRandomBuilding(state, rng = Math.random, { excludePlants = true } = {}) {
  const eligible = state.buildings.filter(b => !b.abandoned && !(excludePlants && b.type === 'plant'));
  if (!eligible.length) return null;
  const b = eligible[Math.floor(rng() * eligible.length) % eligible.length];
  return { fire: igniteBuilding(state, b), building: b };
}

export function dispatchEmergency(state) {
  const fires = state.fires || [];
  if (!fires.length) return { ok: false, reason: 'no fire' };
  state.emergency = { type: 'fire', monthsLeft: 2 };
  for (const f of fires) { f.burn = Math.max(1, f.burn - 1); f.suppressed = true; }
  pushEvent(state, 'dispatch', `Fire crews dispatched to ${fires.length} blaze${fires.length === 1 ? '' : 's'}.`);
  return { ok: true, fires: fires.length };
}

export function spreadFires(state, { rng = Math.random } = {}) {
  state.fires = dedupeFires(state.fires);
  if (!state.fires.length) { state.emergency = null; return { burned: 0, extinguished: 0, spread: 0, active: 0 }; }
  const F = getFields(state);
  const size = state.size;
  let burned = 0, extinguished = 0, spread = 0;
  const remaining = [];
  const active = state.fires.slice();
  const already = (id) => active.some(f => f.buildingId === id) || remaining.some(f => f.buildingId === id);
  for (const f of active) {
    const b = state.buildings.find(x => x.id === f.buildingId);
    if (!b) { extinguished++; continue; }
    const cov = F.fire[idx(state, b.x, b.y)] || 0;
    const boost = (state.emergency?.type === 'fire' ? 22 : 0) + (state.ordinances?.volunteerFire ? 6 : 0);
    const effective = Math.min(100, cov + boost);
    const extChance = (effective / 100) * 0.55 + (f.suppressed ? 0.35 : 0);
    if (rng() < extChance) { extinguished++; pushEvent(state, 'fire-out', `Crews knocked down the fire at ${b.name}.`); continue; }
    f.burn = (f.burn || 3) - 1;
    if (f.burn <= 0) {
      const name = b.name;
      removeBuilding(state, b);
      burned++;
      pushEvent(state, 'fire-destroyed', `${name} burned to the ground.`);
      continue;
    }
    remaining.push(f);
    const spreadChance = Math.max(0.04, 0.22 - effective * 0.0016);
    if (rng() < spreadChance) {
      const near = state.buildings.filter(nb => nb.id !== b.id && !nb.abandoned &&
        !already(nb.id) &&
        nb.x <= b.x + b.w && nb.x + nb.w - 1 >= b.x - 1 &&
        nb.y <= b.y + b.h && nb.y + nb.h - 1 >= b.y - 1);
      if (near.length) {
        const nb = near[Math.floor(rng() * near.length) % near.length];
        const nf = igniteBuilding(state, nb);
        if (nf) { remaining.push(nf); spread++; pushEvent(state, 'fire-spread', `Embers carried the fire to ${nb.name}!`, { buildingId: nb.id }); }
      }
    }
  }
  state.fires = dedupeFires(remaining);
  if (state.emergency) { state.emergency.monthsLeft -= 1; if (state.emergency.monthsLeft <= 0) state.emergency = null; }
  return { burned, extinguished, spread, active: state.fires.length };
}

// Monthly ignition roll. Returns the new fire record or null.
export function rollFireIgnition(state, rng = Math.random, chance = 0.012) {
  if (!state.buildings.length) return null;
  const scaled = chance * (1 + Math.min(1.5, state.buildings.length / 180));
  if (rng() > scaled) return null;
  const hit = igniteRandomBuilding(state, rng);
  return hit ? hit.fire : null;
}

// ---- Natural disasters ------------------------------------------------------
function damageBuilding(state, b, rng, { destroyChance = 0.35 } = {}) {
  if (!b || b.abandoned) return 'none';
  if (b.type === 'plant' && b.kind === 'plant') return 'none';
  if (rng() < destroyChance) { removeBuilding(state, b); return 'destroyed'; }
  b.abandoned = true; b.residents = 0; b.jobs = 0; b.damageMonths = 1;
  return 'damaged';
}

export function triggerTornado(state, rng = Math.random, { x = null, y = null, length = null } = {}) {
  const size = state.size;
  let tx = x ?? Math.floor(size * (0.25 + rng() * 0.5));
  let ty = y ?? Math.floor(size * (0.25 + rng() * 0.5));
  let dx = rng() < 0.5 ? -1 : 1, dy = rng() < 0.5 ? -1 : 1;
  if (rng() < 0.5) dy = 0; else dx = 0;
  const steps = length ?? 8 + Math.floor(rng() * 7);
  const path = [];
  let destroyed = 0, damaged = 0, damagedTiles = 0;
  for (let s = 0; s < steps; s++) {
    if (!inMap(state, tx, ty)) { if (tx < 0 || ty < 0) { tx += Math.abs(dx); ty += Math.abs(dy); } else { tx = clamp(tx, 0, size - 1); ty = clamp(ty, 0, size - 1); } }
    path.push({ x: tx, y: ty });
    for (const b of state.buildings.slice()) {
      if (tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h) {
        const res = damageBuilding(state, b, rng, { destroyChance: 0.45 });
        if (res === 'destroyed') destroyed++; else if (res === 'damaged') damaged++;
      }
    }
    if (rng() < 0.35) state.terrain.tree[idx(state, tx, ty)] = 0;
    tx += dx; ty += dy;
  }
  state.tornadoFx = { path, x: path[path.length - 1].x, y: path[path.length - 1].y, monthsLeft: 1 };
  state.lastDisaster = { type: 'tornado', monthIndex: state.monthIndex, destroyed, damaged };
  pushEvent(state, 'tornado', `A tornado cut a ${path.length}-tile path through town!`, { path });
  return { type: 'tornado', path, destroyed, damaged };
}

export function triggerEarthquake(state, rng = Math.random, { magnitude = 6.5 } = {}) {
  const buildings = state.buildings.slice();
  const fraction = clamp(0.02 + (magnitude - 4) * 0.015, 0.01, 0.15);
  let destroyed = 0, damaged = 0;
  for (const b of buildings) {
    if (b.type === 'plant' && b.kind === 'plant') continue;
    if (rng() > fraction) continue;
    const res = damageBuilding(state, b, rng, { destroyChance: 0.30 });
    if (res === 'destroyed') destroyed++; else if (res === 'damaged') damaged++;
  }
  state.lastDisaster = { type: 'earthquake', monthIndex: state.monthIndex, destroyed, damaged };
  pushEvent(state, 'earthquake', `Earthquake! ${destroyed} buildings collapsed and ${damaged} were condemned.`);
  return { type: 'earthquake', destroyed, damaged };
}

export function triggerFlood(state, rng = Math.random) {
  const size = state.size;
  function nearWater(x, y, r = 3) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (inMap(state, nx, ny) && state.terrain.water[ny * size + nx]) return true;
    }
    return false;
  }
  let destroyed = 0, damaged = 0, floodedTiles = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (state.terrain.water[i]) continue;
    if (state.terrain.height[i] > 1 || !nearWater(x, y, 3)) continue;
    floodedTiles++;
    const t = state.tiles[i];
    if (t.road && rng() < 0.25) t.road = false;
    if (t.building != null) {
      const b = state.buildings.find(b => b.id === t.building);
      if (b && (b.type === 'R' || b.kind === 'R') && rng() < 0.5) {
        const res = damageBuilding(state, b, rng, { destroyChance: 0.25 });
        if (res === 'destroyed') destroyed++; else if (res === 'damaged') damaged++;
      }
    }
  }
  state.lastDisaster = { type: 'flood', monthIndex: state.monthIndex, destroyed, damaged, floodedTiles };
  pushEvent(state, 'flood', `Floodwaters covered ${floodedTiles} low-lying tiles along the shore.`);
  return { type: 'flood', destroyed, damaged, floodedTiles };
}

export function triggerMeteor(state, rng = Math.random, { x = null, y = null, radius = 2 } = {}) {
  const size = state.size;
  const cx = x ?? Math.floor(rng() * size);
  const cy = y ?? Math.floor(rng() * size);
  let destroyed = 0, damaged = 0;
  for (const b of state.buildings.slice()) {
    const bx = b.x + (b.w - 1) / 2, by = b.y + (b.h - 1) / 2;
    if (Math.hypot(bx - cx, by - cy) <= radius + Math.max(b.w, b.h) / 2) {
      if (b.type === 'plant' && b.kind === 'plant') continue;
      const res = damageBuilding(state, b, rng, { destroyChance: 0.85 });
      if (res === 'destroyed') destroyed++; else if (res === 'damaged') damaged++;
    }
  }
  for (let dy = Math.round(-radius * 1.4); dy <= Math.round(radius * 1.4); dy++) for (let dx = Math.round(-radius * 1.4); dx <= Math.round(radius * 1.4); dx++) {
    const nx = cx + dx, ny = cy + dy;
    if (!inMap(state, nx, ny) || Math.hypot(dx, dy) > radius * 1.4) continue;
    state.terrain.tree[ny * size + nx] = 0;
  }
  state.lastDisaster = { type: 'meteor', monthIndex: state.monthIndex, x: cx, y: cy, destroyed, damaged };
  pushEvent(state, 'meteor', `A meteor struck at (${cx}, ${cy})! ${destroyed} buildings vaporized.`);
  return { type: 'meteor', x: cx, y: cy, destroyed, damaged };
}

export function triggerRandomHazard(state, rng = Math.random, hazardChance = 0.024) {
  if (state.flags?.noDisasters) return null;
  if (rng() > hazardChance) return null;
  const roll = rng();
  if (roll < 0.42) { const hit = igniteRandomBuilding(state, rng); return hit ? { type: 'fire', fire: hit.fire } : null; }
  if (roll < 0.62) return triggerTornado(state, rng, { length: 6 + Math.floor(rng() * 5) });
  if (roll < 0.82) return triggerEarthquake(state, rng, { magnitude: 5.5 });
  return triggerFlood(state, rng);
}
