// Mayor's Handbook checklist, driven by live city state and saved progress.
export const TUTORIAL_STEPS = [
  { id: 'zone', label: 'Zone land', hint: 'Pick R, C or I and drag a rectangle.' },
  { id: 'road', label: 'Lay a road', hint: 'Roads give zones access to the rest of town.' },
  { id: 'plant', label: 'Build a power plant', hint: 'Open the plant catalog and place a generator.' },
  { id: 'wire', label: 'Connect power', hint: 'String pylons so zones light up.' },
  { id: 'water', label: 'Bring water', hint: 'Place a pump near water, add pipes and a powered tower.' },
  { id: 'growth', label: 'Watch a building rise', hint: 'Road + power + demand + patience.' },
  { id: 'budget', label: 'Open the Budget', hint: 'Read the ledger and set your tax rates.' },
  { id: 'paper', label: 'Read The Town Crier', hint: 'Open the Paper from the City Desk.' },
];

export function ensureTutorial(state) {
  if (!state.tutorial) state.tutorial = { done: [] };
  if (!Array.isArray(state.tutorial.done)) state.tutorial.done = [];
  return state.tutorial;
}
export function markTutorial(state, id) {
  const t = ensureTutorial(state);
  if (!t.done.includes(id)) t.done.push(id);
  return t.done;
}
export function tutorialDone(state, id) { return ensureTutorial(state).done.includes(id); }

export function updateTutorial(state) {
  const t = ensureTutorial(state);
  const has = (id) => t.done.includes(id);
  const add = (id) => { if (!has(id)) t.done.push(id); };
  if (state.tiles.some(tile => tile.zone)) add('zone');
  if (state.tiles.some(tile => tile.road)) add('road');
  if (state.buildings.some(b => b.kind === 'plant' || b.type === 'plant')) add('plant');
  if ((state.stats?.powerCapacity || 0) > 0) add('wire');
  if ((state.stats?.waterCapacity || 0) > 0) add('water');
  if (state.buildings.some(b => b.source === 'growth' && !b.abandoned && (b.construction || 0) === 0)) add('growth');
  if ((state.newspaper?.issues?.length || 0) > 0) add('paper');
  return progress(state);
}

export function progress(state) {
  const t = ensureTutorial(state);
  const done = TUTORIAL_STEPS.filter(s => t.done.includes(s.id)).length;
  return { done, total: TUTORIAL_STEPS.length, pct: Math.round((done / TUTORIAL_STEPS.length) * 100), complete: done === TUTORIAL_STEPS.length };
}
