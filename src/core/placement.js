// Drag planning for building tools. Kept pure so previews, costs and tests use
// the exact same cell lists as the real placement call.
import { COSTS, ZONE, zoneCost } from './catalog.js';
import { tileAt, idx } from './state.js';
import { applyToolAt } from './actions.js';

export const LINEAR_TOOLS = new Set(['road', 'rail', 'wire', 'pipe']);

export function lineCells(start, end) {
  const cells = [];
  const x0 = start.x, y0 = start.y, x1 = end.x, y1 = end.y;
  const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  if (x0 === x1 && y0 === y1) return [{ x: x0, y: y0 }];
  // Travel along x at the start row, then along y at the destination column.
  let x = x0, y = y0;
  cells.push({ x, y });
  while (x !== x1) { x += dx; cells.push({ x, y }); }
  while (y !== y1) { y += dy; cells.push({ x, y }); }
  return cells;
}

export function rectCells(start, end) {
  const cells = [];
  const x0 = Math.min(start.x, end.x), x1 = Math.max(start.x, end.x);
  const y0 = Math.min(start.y, end.y), y1 = Math.max(start.y, end.y);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push({ x, y });
  return cells;
}

export function planCells(tool, start, end) {
  return LINEAR_TOOLS.has(tool) ? lineCells(start, end) : rectCells(start, end);
}

// Cost of a planned drag without mutating the city. Mirrors actions.js.
export function previewCost(state, tool, cells, opts = {}) {
  let total = 0;
  for (const { x, y } of cells) {
    const t = tileAt(state, x, y);
    if (!t) continue;
    const i = idx(state, x, y);
    const water = !!state.terrain.water[i];
    if (tool === 'bulldoze') { total += COSTS.bulldoze; continue; }
    if (tool.startsWith('zone-')) {
      const zone = tool === 'zone-r' ? ZONE.R : tool === 'zone-c' ? ZONE.C : ZONE.I;
      if (water || t.building != null) continue;
      if (t.zone === zone && t.dense === !!opts.dense) continue;
      total += zoneCost(zone, !!opts.dense);
      continue;
    }
    if (tool === 'road') { if (!t.road && t.building == null) total += COSTS.road + (water ? COSTS.roadBridge : 0); continue; }
    if (tool === 'rail') { if (!t.rail && t.building == null) total += COSTS.rail + (water ? COSTS.railBridge : 0); continue; }
    if (tool === 'wire') { if (!t.wire) total += COSTS.wire; continue; }
    if (tool === 'pipe') { if (!water && !t.pipe) total += COSTS.pipe; continue; }
    if (tool === 'raise') { if (!water && t.building == null && !t.road && !t.rail && state.terrain.height[i] < 7) total += COSTS.raise; continue; }
    if (tool === 'lower') { if (!water && t.building == null && !t.road && !t.rail && state.terrain.height[i] > 0) total += COSTS.lower; continue; }
    if (tool === 'tree') { if (!water && t.building == null && !t.road && !t.rail && !t.zone && !state.terrain.tree[i]) total += COSTS.tree; continue; }
    if (tool === 'water-tool') { if (!water && t.building == null && !t.road && !t.rail && !t.zone && !t.wire && !t.pipe && state.terrain.height[i] === 0) total += COSTS.water; continue; }
  }
  return total;
}

// Apply a whole drag through the validated single-tile actions. Stops early
// when the treasury runs dry; invalid tiles are skipped and reported.
export function applyDrag(state, tool, start, end, opts = {}) {
  const cells = planCells(tool, start, end);
  let placed = 0, cost = 0;
  const reasons = {};
  let stopped = false;
  for (const cell of cells) {
    const res = applyToolAt(state, tool, cell.x, cell.y, opts);
    if (!res.ok) {
      reasons[res.reason] = (reasons[res.reason] || 0) + 1;
      if (res.reason === 'no-money') { stopped = true; break; }
      continue;
    }
    if (res.changed) { placed++; cost += res.cost; }
  }
  return { tool, cells: cells.length, placed, cost, reasons, stopped };
}

// Footprint helpers for single-building tools (plants, services).
export function footprintCells(anchor, w, h) {
  const cells = [];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push({ x: anchor.x + dx, y: anchor.y + dy });
  return cells;
}

export function footprintValid(state, cells) {
  for (const c of cells) {
    if (c.x < 0 || c.y < 0 || c.x >= state.size || c.y >= state.size) return false;
    const t = tileAt(state, c.x, c.y);
    const i = idx(state, c.x, c.y);
    if (state.terrain.water[i] || state.terrain.beach[i]) return false;
    if (!t || t.building != null || t.road || t.rail || t.landmark) return false;
  }
  return true;
}
