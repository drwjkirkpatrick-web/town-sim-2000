// Mayoral approval and the four city advisors. Approval is a weighted read of
// taxes, services, pollution, crime, unemployment and council ordinances.
import { ordinanceModifiers } from './ordinances.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function computeApproval(state) {
  const s = state.stats || (state.stats = {});
  const tax = state.taxRates || { R: 7, C: 7, I: 7 };
  const avgTax = ((tax.R || 0) + (tax.C || 0) + (tax.I || 0)) / 3;
  const cov = s.serviceCoverage || 0;
  const land = s.landValue ?? 50;
  const pollution = s.pollution || 0;
  const crime = s.crime || 0;
  const unemployment = s.unemployment || 0;
  let score = 77 - Math.max(0, avgTax - 7) * 2.4 + (cov - 25) * 0.26 + (land - 50) * 0.10
    - pollution * 0.18 - Math.max(0, crime - 8) * 0.20 - unemployment * 0.45;
  score += ordinanceModifiers(state).approval;
  s.approval = Math.round(clamp(score, 0, 100));
  s.happiness = s.approval;
  return s.approval;
}

export function approvalMood(value) {
  if (value >= 70) return { label: 'Popular', tone: 'good' };
  if (value >= 50) return { label: 'Steady', tone: 'ok' };
  if (value >= 35) return { label: 'Restless', tone: 'warn' };
  return { label: 'On the ropes', tone: 'bad' };
}

export function advisorNotes(state) {
  const s = state.stats || {};
  const tax = state.taxRates || { R: 7, C: 7, I: 7 };
  const avgTax = ((tax.R || 0) + (tax.C || 0) + (tax.I || 0)) / 3;
  const p = state._power || {};
  const w = state._water || {};
  const notes = [];
  // Budget Office
  if (avgTax > 10) notes.push({ role: 'Budget Office', tone: 'bad', text: `Taxes average ${avgTax.toFixed(1)}%. Relief would lift demand — try trimming to 9% or below and funding only the departments you need.` });
  else if (avgTax < 5) notes.push({ role: 'Budget Office', tone: 'warn', text: `Taxes average ${avgTax.toFixed(1)}%. Revenue is thin; check the budget for a growing deficit before services suffer.` });
  else notes.push({ role: 'Budget Office', tone: 'good', text: `Property taxes are ${tax.R}% / ${tax.C}% / ${tax.I}% (R/C/I). Open the Budget desk to see this month's ledger.` });

  // Public Works
  if (p.plantCount === 0) notes.push({ role: 'Public Works', tone: 'bad', text: 'The town has no power plant. Place a plant, then string lines to every zone.' });
  else if (p.shortage) notes.push({ role: 'Public Works', tone: 'bad', text: `Power demand ${Math.round(p.load)} MW exceeds ${p.capacity} MW capacity. Add a plant or trim demand.` });
  else if (w.shortage) notes.push({ role: 'Public Works', tone: 'bad', text: `Water demand ${w.load} exceeds ${w.capacity} gal. Add a powered pump, tower or more pipes.` });
  else if (p.pct > 85) notes.push({ role: 'Public Works', tone: 'warn', text: `The grid is ${p.pct}% loaded. Plan another plant before the next heat wave.` });
  else notes.push({ role: 'Public Works', tone: 'good', text: `Grid at ${p.pct}% (${p.capacity} MW capacity) and water at ${w.capacity || 0} gal. Utilities look steady.` });

  // Planning Department
  if ((s.unemployment || 0) >= 12) notes.push({ role: 'Planning', tone: 'bad', text: `Unemployment is ${s.unemployment}%. Zone commercial or industrial land with road and power access to create jobs.` });
  else if ((s.vacantHomes || 0) > 20) notes.push({ role: 'Planning', tone: 'warn', text: `${s.vacantHomes} homes sit empty. Slow residential zoning and improve services to attract movers.` });
  else notes.push({ role: 'Planning', tone: 'good', text: `Population ${Number(s.population || 0).toLocaleString('en-US')} · ${Number(s.jobs || 0).toLocaleString('en-US')} jobs · RCI demand ${state.demand?.R ?? 0}/${state.demand?.C ?? 0}/${state.demand?.I ?? 0}.` });

  // Parks & Safety
  if ((s.pollution || 0) > 25) notes.push({ role: 'Parks & Safety', tone: 'warn', text: `Pollution averages ${s.pollution}. Buffer industry from homes with parks, or enact Pollution Controls.` });
  else if ((s.crime || 0) > 30) notes.push({ role: 'Parks & Safety', tone: 'warn', text: `Crime is ${s.crime}. A police station or Neighborhood Watch would calm the streets.` });
  else if ((s.serviceCoverage || 0) < 30) notes.push({ role: 'Parks & Safety', tone: 'warn', text: `Service coverage is only ${s.serviceCoverage || 0}. Schools, clinics, fire and parks are the backbone of approval.` });
  else notes.push({ role: 'Parks & Safety', tone: 'good', text: `Crime ${s.crime || 0}, pollution ${s.pollution || 0}, liveability ${s.landValue ?? 50}. A park or stadium would add some sparkle.` });

  return notes;
}
