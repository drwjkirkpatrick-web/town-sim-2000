// Population milestones that grant a civic landmark once each.
import { inMap, idx, tileAt } from './state.js';
import { pushEvent } from './state.js';

export const MILESTONES = [
  { id: 'fountain', pop: 500, name: 'Town Fountain', desc: 'A bronze fountain bubbles in the town square.' },
  { id: 'arch', pop: 2000, name: 'Millennium Arch', desc: 'A golden arch marks the road into a growing town.' },
  { id: 'monument', pop: 6000, name: "Mayor's Monument", desc: 'A stone obelisk honours the city builders.' },
  { id: 'plaza', pop: 12000, name: 'Civic Plaza', desc: 'A grand plaza with a star medallion crowns the city.' },
];
export const MILESTONE_BY_ID = Object.fromEntries(MILESTONES.map(m => [m.id, m]));

function findSpot(state) {
  const size = state.size;
  const cx = state.terrain.center.x, cy = state.terrain.center.y;
  for (let r = 2; r < 20; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (!inMap(state, x, y)) continue;
      const i = idx(state, x, y);
      const t = tileAt(state, x, y);
      if (state.terrain.water[i] || state.terrain.beach[i] || t.building != null || t.road || t.rail || t.landmark) continue;
      return { x, y };
    }
  }
  return null;
}

export function checkMilestones(state) {
  if (!Array.isArray(state.milestones)) state.milestones = [];
  const pop = Math.round(state.stats?.population || 0);
  const unlocked = [];
  for (const m of MILESTONES) {
    if (state.milestones.some(u => u.id === m.id)) continue;
    if (pop < m.pop) continue;
    const spot = findSpot(state);
    const entry = { id: m.id, pop: m.pop, name: m.name, monthIndex: state.monthIndex, x: spot?.x ?? null, y: spot?.y ?? null };
    if (spot) {
      const t = tileAt(state, spot.x, spot.y);
      t.landmark = m.id;
      state.terrain.tree[idx(state, spot.x, spot.y)] = 0;
    }
    state.milestones.push(entry);
    unlocked.push(entry);
    pushEvent(state, 'milestone', `${m.name} unveiled to celebrate ${m.pop.toLocaleString('en-US')} residents.`);
  }
  return unlocked;
}

export function milestoneList(state) {
  const got = new Set((state.milestones || []).map(m => m.id));
  const pop = Math.round(state.stats?.population || 0);
  return MILESTONES.map(m => ({ ...m, unlocked: got.has(m.id), eligible: pop >= m.pop }));
}
