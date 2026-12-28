// Tile inspection used by the Query tool and tests.
import { tileAt, inMap, idx, buildingById } from './state.js';
import { getFields } from './fields.js';
import { getPower, isTilePowered } from './power.js';
import { getWater, isTileWatered } from './water.js';
import { ZONE_INFO } from './catalog.js';
import { roadMask, countMaskBits } from './networks.js';
import { upgradeBlockReason, upgradeCost, upgradeEffectLabel } from './upgrades.js';

const REFLECTIONS = [
  'Every lot is a promise the budget has to keep.',
  'A grid is just a dream with property lines.',
  'The best cities are edited, not written.',
  'Somewhere below this tile, a pipe has an opinion.',
  'Land value is a rumour that everyone agrees on.',
  'One more park would not hurt this street.',
  'A road is a sentence; intersections are punctuation.',
  'The map remembers what the bulldozer forgets.',
  'Trees vote too, quietly.',
  'Taxes are the price of civilisation; services are the receipt.',
];

export function inspectTile(state, x, y) {
  if (!inMap(state, x, y)) return null;
  const i = idx(state, x, y);
  const t = tileAt(state, x, y);
  const terrain = state.terrain;
  const F = getFields(state);
  const b = t.building != null ? buildingById(state, t.building) : null;
  const zoneInfo = ZONE_INFO[t.zone];
  const water = !!terrain.water[i];
  const kind = water ? 'water' : terrain.beach[i] ? 'beach' : 'land';
  const traffic = t.road ? countMaskBits(roadMask(state, x, y)) : 0;
  const info = {
    x, y, kind, water, beach: !!terrain.beach[i], tree: !!terrain.tree[i],
    elevation: terrain.height[i],
    zone: t.zone, zoneKey: zoneInfo?.key || null, zoneName: zoneInfo?.name || 'Unzoned', dense: !!t.dense,
    road: !!t.road, bridge: !!t.bridge, rail: !!t.rail, wire: !!t.wire, pipe: !!t.pipe,
    landmark: t.landmark || null,
    building: b ? {
      id: b.id, name: b.name, kind: b.kind, type: b.type, level: b.level || 1, w: b.w, h: b.h,
      residents: b.residents || 0, jobs: b.jobs || 0, abandoned: !!b.abandoned, construction: b.construction || 0,
      powered: !!b.powered, watered: !!b.watered, age: Math.max(0, state.monthIndex - (b.builtMonth || state.monthIndex)),
      upkeep: b.upkeep || 0, radius: b.radius || 0, output: b.output || 0,
      popCapacity: b.popCapacity || 0, jobCapacity: b.jobCapacity || 0, capacity: b.capacity || 0,
      pollution: b.pollution || 0, upgraded: !!b.upgraded,
      upgradeCost: upgradeCost(b), upgradeEffect: upgradeEffectLabel(b),
      upgradeReason: upgradeBlockReason(state, b),
    } : null,
    powered: isTilePowered(state, x, y),
    power: isTilePowered(state, x, y),
    watered: isTileWatered(state, x, y),
    traffic,
    landValue: F.landValue[i], pollution: F.pollution[i], crime: F.crime[i],
    education: F.education[i], health: F.healthIndex[i],
    police: F.police[i], fire: F.fire[i], park: F.park[i], transit: F.transit[i],
  };
  info.reflection = REFLECTIONS[(x * 7 + y * 13 + (b ? b.id : 0)) % REFLECTIONS.length];
  return info;
}
