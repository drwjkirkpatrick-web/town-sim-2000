// RCI demand: what the town wants more of right now. Demand is a smoothed
// pressure signal in [-100, 100]; growth reads it, the toolbar shows it.
import { ZONE } from './catalog.js';
import { ordinanceModifiers } from './ordinances.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function sectorCounts(state) {
  let pop = 0, jobsR = 0, jobsC = 0, jobsI = 0;
  for (const b of state.buildings) {
    if (b.type === 'R' || b.kind === 'R') pop += Number(b.residents) || 0;
    else if (b.type === 'C' || b.kind === 'C') jobsC += Number(b.jobs) || 0;
    else if (b.type === 'I' || b.kind === 'I') jobsI += Number(b.jobs) || 0;
  }
  return {
    pop: state.stats?.population || pop,
    jobsC: state.stats?.jobsC ?? jobsC,
    jobsI: state.stats?.jobsI ?? jobsI,
    jobs: state.stats?.jobs || (jobsC + jobsI),
  };
}

export function vacantZoned(state) {
  const out = { R: 0, C: 0, I: 0 };
  for (const t of state.tiles) {
    if (!t.zone || t.building != null) continue;
    if (t.zone === ZONE.R) out.R++;
    else if (t.zone === ZONE.C) out.C++;
    else if (t.zone === ZONE.I) out.I++;
  }
  return out;
}

// Raw target pressure before smoothing. Exported for tests and advisor text.
export function demandTargets(state) {
  const counts = sectorCounts(state);
  const vacant = vacantZoned(state);
  const approval = state.stats?.approval ?? 68;
  const landValue = state.stats?.landValue ?? 50;
  const workforce = state.stats?.workforce || Math.round(counts.pop * 0.62);
  const jobs = counts.jobs;
  const tax = state.taxRates || { R: 7, C: 7, I: 7 };
  const approvalFactor = (approval - 50) * 0.18;

  const rTax = (tax.R - 7) * 3.2;
  const cTax = (tax.C - 7) * 2.8;
  const iTax = (tax.I - 7) * 2.6;

  const rTarget = 31 + (jobs - workforce) * 0.32 + (landValue - 50) * 0.16 + approvalFactor
    - rTax - vacant.R * 0.42;
  const cTarget = 27 + counts.pop * 0.016 + (landValue - 50) * 0.10 + approvalFactor
    - counts.jobsC * 0.035 - cTax - vacant.C * 0.50 - Math.max(0, counts.jobsC - counts.pop * 0.55) * 0.04;
  const iTarget = 25 + (workforce - jobs) * 0.34 + (100 - landValue) * 0.06 + approvalFactor * 0.8
    - iTax - vacant.I * 0.46 - Math.max(0, jobs - workforce) * 0.22;

  const om = ordinanceModifiers(state).demand;
  return {
    R: clamp(rTarget + (om.R || 0), -100, 100),
    C: clamp(cTarget + (om.C || 0), -100, 100),
    I: clamp(iTarget + (om.I || 0), -100, 100),
    reasons: { vacant, workforce, jobs, approval, landValue, tax: { ...tax } },
  };
}

// Smooth the visible demand toward the target (no sudden jumps each month).
export function updateDemand(state, { rate = 0.35, targets = null } = {}) {
  const t = targets || demandTargets(state);
  const prev = state.demand || { R: 0, C: 0, I: 0 };
  const next = {
    R: Math.round(clamp(prev.R + (t.R - prev.R) * rate, -100, 100)),
    C: Math.round(clamp(prev.C + (t.C - prev.C) * rate, -100, 100)),
    I: Math.round(clamp(prev.I + (t.I - prev.I) * rate, -100, 100)),
  };
  state.demand = next;
  return next;
}

export function demandLabel(v) {
  if (v >= 55) return 'sizzling';
  if (v >= 20) return 'healthy';
  if (v >= 5) return 'steady';
  if (v > -5) return 'balanced';
  if (v > -25) return 'soft';
  return 'oversupplied';
}
