// Monthly series for the Graphs window: capped at 120 samples.
export const HISTORY_LIMIT = 120;

export function recordHistory(state) {
  if (!Array.isArray(state.history)) state.history = [];
  const s = state.stats || {};
  const prev = state.history[state.history.length - 1];
  if (prev && prev.monthIndex === state.monthIndex) {
    Object.assign(prev, snapshot(state));
  } else {
    state.history.push({ monthIndex: state.monthIndex, ...snapshot(state) });
    if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
  }
  return state.history;
}
function snapshot(state) {
  const s = state.stats || {};
  return {
    population: Math.round(s.population || 0), funds: Math.round(state.money || 0),
    approval: Math.round(s.approval ?? 68), unemployment: Math.round((s.unemployment || 0) * 10) / 10,
    demand: { R: state.demand?.R ?? 0, C: state.demand?.C ?? 0, I: state.demand?.I ?? 0 },
    landValue: Math.round(s.landValue ?? 50),
  };
}

export const GRAPH_TABS = [
  { id: 'population', label: 'Population', color: '#1f6fb2', get: h => h.population },
  { id: 'funds', label: 'Funds', color: '#1d6b36', get: h => h.funds },
  { id: 'approval', label: 'Approval', color: '#8a5b00', get: h => h.approval },
  { id: 'rci', label: 'RCI Demand', color: '#7a2a55', get: h => h.demand.R, multi: [['R', '#3a9b48', h => h.demand.R], ['C', '#3f6fd4', h => h.demand.C], ['I', '#b58a16', h => h.demand.I]] },
  { id: 'unemployment', label: 'Unemployment', color: '#9a1d16', get: h => h.unemployment },
];

export function seriesFor(history, tabId) {
  const tab = GRAPH_TABS.find(t => t.id === tabId) || GRAPH_TABS[0];
  return history.map(h => ({ monthIndex: h.monthIndex, value: tab.get(h) }));
}

export function valueBounds(values, { zeroBase = false } = {}) {
  const clean = values.filter(v => Number.isFinite(v));
  if (!clean.length) return { min: 0, max: 1 };
  let min = Math.min(...clean), max = Math.max(...clean);
  if (zeroBase) min = Math.min(0, min);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.1;
  return zeroBase ? { min: Math.min(0, min), max: max + pad } : { min: min - pad, max: max + pad };
}
