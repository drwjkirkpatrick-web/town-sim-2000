// Building upgrades: one paid renovation per building that raises capacity,
// output, coverage or radius and swaps to an upgraded art variant.
// Pure rules only — money/undo/event bookkeeping lives in actions.js.

const BASE_COST = {
  R: 450, C: 550, I: 700,
  park: 150, police: 300, fire: 300, school: 400, hospital: 600,
  stadium: 1500, 'rail-station': 500, pump: 250, 'water-tower': 450,
};
const PLANT_COST = { coal: 2500, oil: 1800, wind: 800, solar: 1000, nuclear: 5000 };
const UPGRADEABLE_SERVICE_RADIUS = new Set(['park', 'police', 'fire', 'school', 'hospital', 'stadium', 'rail-station']);

const round50 = (n) => Math.max(100, Math.round(n / 50) * 50);

export function isUpgradable(b) {
  if (!b) return false;
  if (b.type === 'R' || b.type === 'C' || b.type === 'I') return (b.popCapacity || 0) > 0 || (b.jobCapacity || 0) > 0;
  if (b.kind === 'plant') return (b.output || 0) > 0;
  if (b.kind === 'pump' || b.kind === 'water-tower') return (b.capacity || 0) > 0;
  if (UPGRADEABLE_SERVICE_RADIUS.has(b.kind)) return (b.radius || 0) > 0;
  return false;
}

export function upgradeCost(b) {
  if (!isUpgradable(b)) return 0;
  if (b.kind === 'plant') return PLANT_COST[b.source] || 2000;
  if (b.type === 'R' || b.type === 'C' || b.type === 'I') {
    const area = Math.max(1, (b.w || 1) * (b.h || 1));
    const level = Math.max(1, b.level || 1);
    return round50((BASE_COST[b.type] || 500) * area * (1 + 0.35 * (level - 1)));
  }
  return round50(BASE_COST[b.kind] || 400);
}

export function upgradeEffectLabel(b) {
  if (!isUpgradable(b)) return '';
  if (b.type === 'R') return '+60% resident capacity';
  if (b.type === 'C' || b.type === 'I') return '+60% jobs capacity';
  if (b.kind === 'plant') return '+50% output, -20% pollution, +25% upkeep';
  if (b.kind === 'pump' || b.kind === 'water-tower') return '+50% water capacity, +25% upkeep';
  return 'Wider coverage, +35% upkeep';
}

export function upgradeBlockReason(state, b) {
  if (!b) return 'missing';
  if (!isUpgradable(b)) return 'not-upgradable';
  if (b.upgraded) return 'already-upgraded';
  if (b.abandoned) return 'abandoned';
  if ((b.construction || 0) > 0) return 'under-construction';
  return null;
}
