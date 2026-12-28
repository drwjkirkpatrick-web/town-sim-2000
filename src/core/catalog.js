// Game balance tables and labels. Keeping numbers in one pure module makes the
// economy easy to test, tune and explain in the newspaper.

export const ZONE = Object.freeze({ NONE: 0, R: 1, C: 2, I: 3 });

export const ZONE_INFO = {
  [ZONE.R]: { key: 'R', name: 'Residential', color: '#3a9b48', glyph: 'R' },
  [ZONE.C]: { key: 'C', name: 'Commercial', color: '#3f6fd4', glyph: 'C' },
  [ZONE.I]: { key: 'I', name: 'Industrial', color: '#d5a52e', glyph: 'I' },
};

export const DIFFICULTY = {
  easy: { label: 'Easy', funds: 20000, disasterChance: 0.012 },
  medium: { label: 'Medium', funds: 10000, disasterChance: 0.024 },
  hard: { label: 'Hard', funds: 5000, disasterChance: 0.042 },
};

export const START_FUNDS = Object.fromEntries(Object.entries(DIFFICULTY).map(([k, v]) => [k, v.funds]));

export const COSTS = Object.freeze({
  bulldoze: 2,
  zoneLight: 5,
  zoneDense: 10,
  road: 10,
  roadBridge: 15,
  rail: 20,
  railBridge: 25,
  wire: 5,
  pipe: 8,
  raise: 20,
  lower: 20,
  tree: 10,
  water: 30,
  pump: 250,
  tower: 500,
  park: 100,
  police: 500,
  fire: 500,
  school: 600,
  hospital: 800,
  stadium: 3000,
});

export const ROAD_COST = COSTS.road;
export const RAIL_COST = COSTS.rail;

export const PLANTS = [
  { id: 'coal', name: 'Coal Plant', short: 'Coal', w: 3, h: 3, cost: 5000, output: 600, upkeep: 180, pollution: 95, color: '#6b5a4a', desc: 'Cheap, powerful and smoky. A classic first plant — keep it downwind of homes.' },
  { id: 'oil', name: 'Oil Plant', short: 'Oil', w: 3, h: 3, cost: 3500, output: 450, upkeep: 130, pollution: 70, color: '#7b5b3a', desc: 'Mid-priced workhorse with a smaller smokestack than coal.' },
  { id: 'wind', name: 'Wind Farm', short: 'Wind', w: 2, h: 2, cost: 1500, output: 90, upkeep: 25, pollution: 0, color: '#d7e3e8', desc: 'Clean and cheap to run, but the turbines need room and produce little.' },
  { id: 'solar', name: 'Solar Array', short: 'Solar', w: 2, h: 2, cost: 2200, output: 70, upkeep: 18, pollution: 0, color: '#284b8a', desc: 'Silent and spotless. Output is modest; pair with wind or storage.' },
  { id: 'nuclear', name: 'Nuclear Plant', short: 'Nuclear', w: 3, h: 3, cost: 12000, output: 2000, upkeep: 320, pollution: 5, color: '#8b8f9a', desc: 'Enormous output for a growing metropolis. Expensive to build and run.' },
];
export const PLANT_BY_ID = Object.fromEntries(PLANTS.map(p => [p.id, p]));

export const SERVICES = [
  { id: 'park', kind: 'park', name: 'Pocket Park', w: 1, h: 1, cost: 100, upkeep: 5, radius: 4, color: '#4f9b46', zone: 'park', desc: 'A pocket of green that lifts nearby land value and approval.' },
  { id: 'police', kind: 'police', name: 'Police Station', w: 2, h: 2, cost: 500, upkeep: 45, radius: 8, color: '#2f66cf', zone: 'police', desc: 'Reduces crime within eight tiles.' },
  { id: 'fire', kind: 'fire', name: 'Fire Station', w: 2, h: 2, cost: 500, upkeep: 45, radius: 8, color: '#c94032', zone: 'fire', desc: 'Prevents and fights fires within eight tiles.' },
  { id: 'school', kind: 'school', name: 'School', w: 2, h: 2, cost: 600, upkeep: 55, radius: 8, color: '#c79a4b', zone: 'school', desc: 'Educates the town and supports high-value industry.' },
  { id: 'hospital', kind: 'hospital', name: 'Hospital', w: 2, h: 2, cost: 800, upkeep: 75, radius: 9, color: '#e8e6df', zone: 'health', desc: 'Improves health and approval within nine tiles.' },
  { id: 'stadium', kind: 'stadium', name: 'Stadium', w: 3, h: 3, cost: 3000, upkeep: 180, radius: 12, color: '#d9d0a4', zone: 'stadium', desc: 'A big civic draw: boosts approval and commercial demand within twelve tiles.' },
];
export const SERVICE_BY_ID = Object.fromEntries(SERVICES.map(s => [s.id, s]));

export const PUMP = { id: 'pump', kind: 'pump', name: 'Water Pump', w: 1, h: 1, cost: COSTS.pump, upkeep: 12, capacity: 160 };
export const WATER_TOWER = { id: 'tower', kind: 'water-tower', name: 'Water Tower', w: 1, h: 1, cost: COSTS.tower, upkeep: 8, capacity: 80 };
export const STATION = { id: 'station', kind: 'rail-station', name: 'Train Station', w: 2, h: 2, cost: 900, upkeep: 40, radius: 7, zone: 'transit' };

export const ORDINANCE_IDS = [
  'salesTax', 'incomeTax', 'gambling', 'parkingFees',
  'volunteerFire', 'smokingBan', 'freeClinics', 'neighborhoodWatch',
  'proReading', 'tourismAds', 'businessAds', 'beautification',
  'energyConservation', 'pollutionControls',
];

export function zoneCost(zone, dense) {
  if (!zone) return 0;
  return dense ? COSTS.zoneDense : COSTS.zoneLight;
}
