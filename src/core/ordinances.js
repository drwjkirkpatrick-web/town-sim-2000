// City ordinances: twelve council programs with real monthly costs or
// revenues and small, legible modifiers to demand, liveability and utilities.
import { setDerived } from './state.js';

export const ORDINANCES = [
  { id: 'salesTax', category: 'Finance', name: '1% Sales Tax', desc: 'A small levy on every counter sale. Reliable revenue, but it cools commercial demand.', effect: 'C demand −4' },
  { id: 'incomeTax', category: 'Finance', name: '1% Income Tax', desc: 'Payroll withholding from working residents. Helps the treasury; nudges families away.', effect: 'R demand −4' },
  { id: 'gambling', category: 'Finance', name: 'Legalized Gambling', desc: 'Licenses and tables bring in cash, but the back rooms attract trouble.', effect: 'Crime +10, approval −2' },
  { id: 'parkingFees', category: 'Finance', name: 'Parking Fees', desc: 'Meters downtown. A steady trickle of coins with a slight drag on shops.', effect: 'C demand −2' },
  { id: 'volunteerFire', category: 'Safety & Health', name: 'Volunteer Fire Department', desc: 'Neighbours with hoses and a siren. Cheap protection for a small town.', effect: 'Fire coverage +8' },
  { id: 'smokingBan', category: 'Safety & Health', name: 'Public Smoking Ban', desc: 'Cleaner cafés and bus stops. Small administrative cost, better public health.', effect: 'Health +6' },
  { id: 'freeClinics', category: 'Safety & Health', name: 'Free Clinics', desc: 'Walk-in care for residents. Costs money, improves health and goodwill.', effect: 'Health +10, approval +1' },
  { id: 'neighborhoodWatch', category: 'Safety & Health', name: 'Neighborhood Watch', desc: 'Porch lights and phone trees. Cuts crime at a modest price.', effect: 'Crime −8' },
  { id: 'proReading', category: 'Education', name: 'Pro-Reading Campaign', desc: 'Library cards and read-aloud mornings. Builds an educated workforce.', effect: 'Education +10' },
  { id: 'beautification', category: 'Promotional', name: 'City Beautification', desc: 'Flower baskets, clean signs and paint. Lifts land value and civic pride.', effect: 'Land value +5, approval +2' },
  { id: 'energyConservation', category: 'Other', name: 'Energy Conservation', desc: 'Insulation rebates and smarter streetlights. Stretches every power plant 10% further.', effect: 'Power capacity +10%' },
  { id: 'pollutionControls', category: 'Other', name: 'Pollution Controls', desc: 'Scrubbers and smoke rules. Cuts industrial grime by 15%.', effect: 'Pollution −15%' },
];
export const ORDINANCE_BY_ID = Object.fromEntries(ORDINANCES.map(o => [o.id, o]));
export const ORDINANCE_CATEGORIES = ['Finance', 'Safety & Health', 'Education', 'Promotional', 'Other'];

function baseFigures(state) {
  const pop = state.stats?.population || 0;
  const workforce = state.stats?.workforce || Math.round(pop * 0.62);
  const jobs = (state.stats?.jobsC || 0) + (state.stats?.jobsI || 0);
  const buildings = state.buildings?.length || 0;
  return { pop, workforce, jobs, buildings };
}

// Net monthly effect if this ordinance were enacted: + revenue, - cost.
export function ordinanceCost(state, id) {
  const { pop, workforce, jobs, buildings } = baseFigures(state);
  switch (id) {
    case 'salesTax': return Math.round(pop * 0.35 + jobs * 0.15);
    case 'incomeTax': return Math.round(workforce * 0.4);
    case 'gambling': return 120 + Math.round(pop * 0.2);
    case 'parkingFees': return 30 + Math.round(jobs * 0.25);
    case 'volunteerFire': return -(20 + Math.round(buildings * 0.5));
    case 'smokingBan': return -(25 + Math.round(pop * 0.03));
    case 'freeClinics': return -(50 + Math.round(pop * 0.08));
    case 'neighborhoodWatch': return -(30 + Math.round(pop * 0.03));
    case 'proReading': return -(40 + Math.round(pop * 0.04));
    case 'beautification': return -(45 + Math.round(pop * 0.03));
    case 'energyConservation': return -30;
    case 'pollutionControls': return -(70 + Math.round(buildings * 1.5));
    default: return 0;
  }
}

export function emptyModifiers() {
  return { demand: { R: 0, C: 0, I: 0 }, crime: 0, health: 0, education: 0, landValue: 0, approval: 0, fireBonus: 0, pollutionFactor: 1, powerBonus: 0 };
}

export function updateOrdinances(state) {
  const mods = emptyModifiers();
  let net = 0, revenue = 0, expense = 0;
  const active = [];
  for (const o of ORDINANCES) {
    if (!state.ordinances?.[o.id]) continue;
    active.push(o.id);
    const c = ordinanceCost(state, o.id);
    net += c;
    if (c >= 0) revenue += c; else expense += -c;
    switch (o.id) {
      case 'salesTax': mods.demand.C -= 4; break;
      case 'incomeTax': mods.demand.R -= 4; break;
      case 'gambling': mods.crime += 10; mods.approval -= 2; break;
      case 'parkingFees': mods.demand.C -= 2; break;
      case 'volunteerFire': mods.fireBonus += 8; break;
      case 'smokingBan': mods.health += 6; break;
      case 'freeClinics': mods.health += 10; mods.approval += 1; break;
      case 'neighborhoodWatch': mods.crime -= 8; break;
      case 'proReading': mods.education += 10; break;
      case 'beautification': mods.landValue += 5; mods.approval += 2; break;
      case 'energyConservation': mods.powerBonus += 0.10; break;
      case 'pollutionControls': mods.pollutionFactor *= 0.85; mods.approval += 1; break;
      default: break;
    }
  }
  const summary = { active, net, revenue, expense, modifiers: mods };
  setDerived(state, '_ordinanceSummary', summary);
  return summary;
}

export function getOrdinanceSummary(state) {
  return state._ordinanceSummary || updateOrdinances(state);
}

export function ordinanceModifiers(state) {
  return getOrdinanceSummary(state).modifiers;
}

export function setOrdinance(state, id, on) {
  if (!ORDINANCE_BY_ID[id]) return { ok: false, error: 'Unknown ordinance.' };
  state.ordinances = state.ordinances || {};
  if (on) state.ordinances[id] = true; else delete state.ordinances[id];
  return { ok: true, id, on: !!on, summary: updateOrdinances(state) };
}
