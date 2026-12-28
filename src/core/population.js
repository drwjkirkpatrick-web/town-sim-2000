// Population, jobs and migration. Buildings hold residents/jobs; each month
// people move in or out along with job prospects, approval and taxes.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function computePopulationSnapshot(state) {
  let pop = 0, jobsC = 0, jobsI = 0, housingCapacity = 0, jobCapacity = 0, vacantHomes = 0;
  for (const b of state.buildings) {
    if (b.abandoned) continue;
    if (b.type === 'R' || b.kind === 'R') {
      pop += b.residents || 0;
      housingCapacity += b.popCapacity || 0;
      vacantHomes += Math.max(0, (b.popCapacity || 0) - (b.residents || 0));
    } else if (b.type === 'C' || b.kind === 'C') {
      jobsC += b.jobs || 0; jobCapacity += b.jobCapacity || 0;
    } else if (b.type === 'I' || b.kind === 'I') {
      jobsI += b.jobs || 0; jobCapacity += b.jobCapacity || 0;
    }
  }
  const jobs = jobsC + jobsI;
  const workforce = Math.round(pop * 0.62);
  const employed = Math.min(workforce, jobs);
  const unemployment = workforce > 0 ? Math.round(((workforce - employed) / workforce) * 1000) / 10 : 0;
  const s = state.stats || (state.stats = {});
  s.population = pop;
  s.jobs = jobs; s.jobsC = jobsC; s.jobsI = jobsI;
  s.jobCapacity = jobCapacity;
  s.workforce = workforce; s.employed = employed; s.unemployment = unemployment;
  s.housingCapacity = housingCapacity; s.vacantHomes = vacantHomes;
  s.laborParticipation = pop > 0 ? Math.round((workforce / pop) * 100) : 0;
  return { population: pop, jobs, jobsC, jobsI, workforce, employed, unemployment, housingCapacity, vacantHomes, jobCapacity };
}

// Monthly migration: residents and workers drift toward target occupancy.
export function updatePopulation(state, { rate = 0.5 } = {}) {
  const before = computePopulationSnapshot(state);
  const approval = state.stats.approval ?? 68;
  const demandR = state.demand?.R ?? 30;
  const demandC = state.demand?.C ?? 30;
  const demandI = state.demand?.I ?? 30;
  const taxR = state.taxRates?.R ?? 7;
  const jobSurplus = before.jobs - before.workforce;
  const laborPool = before.workforce;
  for (const b of state.buildings) {
    if (b.abandoned || (b.construction || 0) > 0) continue;
    if (b.type === 'R') {
      const cap = b.popCapacity || 0;
      if (!cap) continue;
      let targetRate = 0.72 + demandR / 500 + Math.min(0.25, jobSurplus / 500)
        - (before.unemployment / 100) * 0.55 + ((approval - 50) / 100) * 0.25
        - Math.max(0, taxR - 7) * 0.025;
      targetRate = clamp(targetRate, 0.05, 1);
      const target = Math.round(cap * targetRate);
      const diff = target - (b.residents || 0);
      if (diff !== 0) {
        let delta = Math.trunc(diff * rate);
        if (delta === 0) delta = Math.sign(diff);
        b.residents = clamp((b.residents || 0) + delta, 0, cap);
      }
    } else if (b.type === 'C' || b.type === 'I') {
      const cap = b.jobCapacity || 0;
      if (!cap) continue;
      const sectorDemand = b.type === 'C' ? demandC : demandI;
      const workerSupply = b.type === 'C' ? Math.min(laborPool, cap * 1.2) : laborPool;
      let targetRate = 0.68 + sectorDemand / 500 + (b.type === 'I' ? (laborPool - before.jobs) / 600 : 0.02)
        + ((approval - 50) / 100) * 0.15 - Math.max(0, (state.taxRates?.[b.type] ?? 7) - 7) * 0.03;
      if (laborPool < 20) targetRate = Math.max(targetRate, 0.78);
      targetRate = clamp(targetRate, 0.08, 1);
      const target = Math.round(cap * targetRate);
      const diff = target - (b.jobs || 0);
      if (diff !== 0) {
        let delta = Math.trunc(diff * rate);
        if (delta === 0) delta = Math.sign(diff);
        b.jobs = clamp((b.jobs || 0) + delta, 0, cap);
      }
    }
  }
  const after = computePopulationSnapshot(state);
  state.stats.netMigration = after.population - before.population;
  return { ...after, netMigration: state.stats.netMigration };
}

export function populationLabel(pop) {
  if (pop >= 100000) return 'Metropolis';
  if (pop >= 20000) return 'City';
  if (pop >= 5000) return 'Large Town';
  if (pop >= 1000) return 'Town';
  if (pop >= 250) return 'Village';
  return pop > 0 ? 'Hamlet' : 'Frontier';
}
