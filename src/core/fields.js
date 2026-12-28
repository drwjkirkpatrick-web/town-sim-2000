// Coverage and liveability fields. Public services, pollution and water
// proximity produce per-tile maps used by growth, query, overlays and approval.
import { inMap, idx, setDerived } from './state.js';
import { SERVICE_BY_ID } from './catalog.js';
import { ordinanceModifiers } from './ordinances.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const COVER_LAYERS = ['police', 'fire', 'school', 'health', 'park', 'stadium', 'transit'];

function stamp(field, state, b, radius, strength) {
  const size = state.size;
  const r = Math.max(0, Math.round(radius));
  const cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(size - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(size - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d > r + 0.01) continue;
    const v = Math.round(strength * (1 - d / (r + 1)) * 1.0 + strength * 0.2);
    const i = y * size + x;
    if (v > field[i]) field[i] = Math.min(100, v);
  }
}

function stampPollution(field, state, b, radius, intensity) {
  const size = state.size;
  const r = Math.max(0, Math.round(radius));
  const cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(size - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(size - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      const v = intensity * (1 - d / (r + 1));
      const i = y * size + x;
      if (v > field[i]) field[i] = v;
    }
  }
}

export function computeFields(state, opts = {}) {
  const size = state.size, n = size * size;
  const F = {
    police: new Uint8Array(n), fire: new Uint8Array(n), school: new Uint8Array(n),
    health: new Uint8Array(n), park: new Uint8Array(n), stadium: new Uint8Array(n), transit: new Uint8Array(n),
    pollution: new Uint8Array(n), crime: new Uint8Array(n), education: new Uint8Array(n),
    healthIndex: new Uint8Array(n), landValue: new Uint8Array(n),
  };
  const funding = state.funding || {};
  const mods = ordinanceModifiers(state);
  for (const b of state.buildings) {
    if (b.abandoned) continue;
    const fKey = b.serviceZone || b.kind;
    if (b.type === 'service' || b.serviceZone) {
      const layer = { police: 'police', fire: 'fire', school: 'school', health: 'health', park: 'park', stadium: 'stadium', transit: 'transit' }[fKey];
      if (layer) {
        let strength = b.radius ? 70 + Math.min(30, b.radius * 2) : 55;
        if (layer === 'police') strength *= (funding.police ?? 100) / 100;
        if (layer === 'fire') strength *= (funding.fire ?? 100) / 100;
        if (layer === 'health') strength *= (funding.health ?? 100) / 100;
        if (layer === 'school') strength *= (funding.education ?? 100) / 100;
        if (layer === 'transit') strength *= (funding.transit ?? 100) / 100;
        stamp(F[layer], state, b, b.radius || 6, strength);
      }
    }
    if (b.type === 'I' || b.kind === 'I') {
      stampPollution(F.pollution, state, b, 4, 35 + (b.level || 1) * 8);
    } else if (b.kind === 'plant' || b.type === 'plant') {
      const intensity = b.pollution ?? (b.source === 'coal' ? 95 : b.source === 'oil' ? 70 : 5);
      if (intensity > 4) stampPollution(F.pollution, state, b, b.source === 'nuclear' ? 2 : 5, intensity * 0.65);
    }
  }
  // Road traffic adds a little grime beside busy roads.
  for (let y = 2; y < size - 2; y += 2) for (let x = 2; x < size - 2; x += 2) {
    const i = y * size + x;
    if (!state.tiles[i].road) continue;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
      const j = (y + dy) * size + x + dx;
      F.pollution[j] = Math.min(255, F.pollution[j] + 4);
    }
  }
  // Water proximity (within 2 tiles of a water tile)
  const waterNear = new Uint8Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (state.terrain.water[i]) continue;
    for (let dy = -2; dy <= 2 && !waterNear[i]; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy > 5) continue;
      if (inMap(state, x + dx, y + dy) && state.terrain.water[idx(state, x + dx, y + dy)]) { waterNear[i] = 1; break; }
    }
  }
  // Ordinance modifiers reshape the raw fields
  if (mods.pollutionFactor !== 1) for (let i = 0; i < n; i++) F.pollution[i] = Math.round(F.pollution[i] * mods.pollutionFactor);
  if (mods.fireBonus) for (let i = 0; i < n; i++) if (!state.terrain.water[i]) F.fire[i] = Math.min(100, F.fire[i] + mods.fireBonus);
  // Derived indices
  for (let i = 0; i < n; i++) {
    if (state.terrain.water[i]) { F.landValue[i] = 0; F.education[i] = 0; F.healthIndex[i] = 0; F.crime[i] = 0; continue; }
    F.education[i] = clamp(Math.round(F.school[i] * 0.9 + 6 + mods.education), 0, 100);
    F.healthIndex[i] = clamp(Math.round(F.health[i] * 0.9 + 8 + mods.health - F.pollution[i] * 0.22), 0, 100);
    let lv = 46 + F.park[i] * 0.18 + F.stadium[i] * 0.08 + F.transit[i] * 0.16 + (waterNear[i] ? 7 : 0)
      + (F.education[i] - 50) * 0.10 + (F.healthIndex[i] - 50) * 0.08 - F.pollution[i] * 0.34 + mods.landValue;
    if (state.terrain.tree[i]) lv += 1;
    F.landValue[i] = clamp(Math.round(lv), 0, 100);
  }
  // Crime depends on population and police, plus local disorder.
  const pop = state.stats?.population || 0;
  const baseCrime = clamp(10 + pop / 900 * 4 - (funding.police ?? 100) * 0.02, 2, 50);
  for (let i = 0; i < n; i++) {
    if (state.terrain.water[i]) continue;
    const densityBoost = state.tiles[i].building != null ? 3 : 0;
    F.crime[i] = clamp(Math.round(baseCrime + densityBoost - F.police[i] * 0.20 + mods.crime), 0, 100);
  }
  // City averages: prefer zoned/built land, fall back to buildable land.
  let total = 0, count = 0, lvSum = 0, lvCount = 0, polSum = 0, crimeSum = 0, eduSum = 0, hSum = 0, covSum = 0, covCount = 0;
  for (let i = 0; i < n; i++) {
    if (state.terrain.water[i]) continue;
    const t = state.tiles[i];
    const built = t.zone || t.building != null || t.road;
    if (built) {
      lvSum += F.landValue[i]; lvCount++;
      polSum += F.pollution[i]; crimeSum += F.crime[i]; eduSum += F.education[i]; hSum += F.healthIndex[i];
      covSum += F.police[i] + F.fire[i] + F.school[i] + F.health[i]; covCount += 4;
    }
    total++;
  }
  if (!lvCount) {
    for (let i = 0; i < n; i++) if (!state.terrain.water[i]) { lvSum += F.landValue[i]; lvCount++; }
  }
  const stats = state.stats || (state.stats = {});
  stats.landValue = lvCount ? Math.round(lvSum / lvCount) : 50;
  stats.pollution = lvCount ? Math.round(polSum / lvCount) : 0;
  stats.crime = lvCount ? Math.round(crimeSum / lvCount) : baseCrime;
  stats.education = lvCount ? Math.round(eduSum / lvCount) : 6;
  stats.health = lvCount ? Math.round(hSum / lvCount) : 8;
  stats.serviceCoverage = covCount ? Math.round(covSum / covCount) : 0;
  F.waterNear = waterNear;
  setDerived(state, '_fields', F);
  return F;
}

export function getFields(state) {
  if (!state._fields) computeFields(state);
  return state._fields;
}
