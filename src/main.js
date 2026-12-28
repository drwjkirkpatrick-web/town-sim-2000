// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
import { initMenus } from './ui/menus.js';
import { initCameraControls } from './ui/cameraControls.js';
import { buildToolbar, buildQuickbar, createTooltip, ALL_TOOLS } from './ui/toolbar.js';
import { generateTerrain } from './core/terrain.js';
import { CityRenderer } from './render/renderer.js';

const menubar = document.querySelector('#menubar');
const statusHint = document.querySelector('#status-hint');
const statusTool = document.querySelector('#status-tool');
const statusCoords = document.querySelector('#status-coords');
const canvas = document.querySelector('#city-canvas');
const tooltipEl = document.querySelector('#tooltip');

// ---- World preview ---------------------------------------------------------
const seed = 2000;
const terrain = generateTerrain(seed);
const renderer = new CityRenderer(canvas);
renderer.setTerrain(terrain);
renderer.centerOn(17, 27, 0.95);
const placeholder = document.querySelector('#attract-placeholder');
if (placeholder) placeholder.remove();

let spaceHeld = false;
window.addEventListener('keydown', (ev) => { if (ev.code === 'Space' && !isTyping(ev)) spaceHeld = true; });
window.addEventListener('keyup', (ev) => { if (ev.code === 'Space') spaceHeld = false; });
window.addEventListener('blur', () => { spaceHeld = false; });

const cameraControls = initCameraControls({
  canvas,
  renderer,
  statusCoords,
  isSpaceHeld: () => spaceHeld,
  onHover: (hit) => {
    if (activeTool !== 'pointer') return;
    if (hit) {
      const t = renderer.terrain;
      const i = hit.y * t.size + hit.x;
      const kind = t.water[i] ? 'Water' : t.beach[i] ? 'Beach' : 'Land';
      statusHint.textContent = `${kind}${t.tree[i] ? ' · Woods' : ''} · elevation ${hit.tile.elevation} — right-drag to pan, wheel to zoom.`;
    } else {
      statusHint.textContent = 'Right-drag to pan · wheel to zoom · [ ] rotate · Home centres · arrows/WASD pan.';
    }
  },
});

// ---- Tool palette + City Desk ---------------------------------------------
const tooltip = createTooltip(tooltipEl);
const uiState = { tool: 'pointer', dense: false, underground: false };
const toolById = new Map(ALL_TOOLS.map(t => [t.id, t]));

function setStatusForTool(item) {
  statusTool.textContent = item.name;
  statusHint.textContent = item.hint;
  canvas.classList.toggle('tool-cursor', item.id !== 'pointer');
}

const toolbar = buildToolbar(document.querySelector('#toolbar'), {
  tooltip,
  onSelect: (item) => selectTool(item.id),
  onToggle: (which) => {
    if (which === 'dense') {
      uiState.dense = !uiState.dense;
      toolbar.setDense(uiState.dense);
      statusHint.textContent = uiState.dense ? 'Dense zoning ON — R/C/I tools now draw tall, water-hungry districts ($10/tile).' : 'Light zoning ON — R/C/I tools draw low neighbourhoods ($5/tile).';
    } else if (which === 'underground') {
      toggleUnderground();
    }
  },
  onAction: (action) => handleAction(action),
});
const quickbar = buildQuickbar(document.querySelector('#quickbar'), {
  tooltip,
  onAction: (action) => handleAction(action),
});

function selectTool(id) {
  const item = toolById.get(id);
  if (!item || item.action || item.toggle) return;
  uiState.tool = id;
  toolbar.setActive(id);
  setStatusForTool(item);
  if (id === 'pointer') {
    statusTool.textContent = 'Pointer';
    statusHint.textContent = 'Right-drag to pan · wheel to zoom · hover a tile to read it.';
  }
  window.dispatchEvent(new CustomEvent('town:tool', { detail: { tool: id, dense: uiState.dense } }));
}

function toggleUnderground() {
  uiState.underground = !uiState.underground;
  toolbar.setUnderground(uiState.underground);
  renderer.underground = uiState.underground;
  renderer.render();
  statusHint.textContent = uiState.underground ? 'Underground view ON — pipes and wires are highlighted (detail arrives with the waterworks).' : 'Underground view OFF.';
}

// ---- Action router --------------------------------------------------------
const handlers = {
  'view-zoom-in': () => renderer.setZoom(renderer.camera.zoom * 1.15),
  'view-zoom-out': () => renderer.setZoom(renderer.camera.zoom / 1.15),
  'view-rotate-cw': () => renderer.rotate(1),
  'view-rotate-ccw': () => renderer.rotate(-1),
  'view-center': () => renderer.centerOn(terrain.center.x, terrain.center.y),
  'toggle-underground': toggleUnderground,
};
function handleAction(action) {
  if (handlers[action]) { handlers[action](); return; }
  statusHint.textContent = `“${action.replaceAll('-', ' ')}” arrives in a later build prompt.`;
}
window.__townHandlers = handlers;

initMenus(menubar, (action) => {
  window.dispatchEvent(new CustomEvent('town:action', { detail: { action } }));
});
window.addEventListener('town:action', (ev) => {
  const action = ev.detail.action;
  if (action === 'toggle-dense') {
    uiState.dense = !uiState.dense; toolbar.setDense(uiState.dense); return;
  }
  handleAction(action);
});

// ---- Keyboard tool shortcuts ---------------------------------------------
const shortcutMap = new Map(ALL_TOOLS.filter(t => t.key && !t.action).map(t => [t.key.toLowerCase(), t.id]));
window.addEventListener('keydown', (ev) => {
  if (isTyping(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const key = ev.key.toLowerCase();
  if (key === 'h') { handleAction('open-handbook'); return; }
  const id = shortcutMap.get(key);
  if (id && (!ev.shiftKey || ['+'].includes(key))) {
    ev.preventDefault();
    selectTool(id);
  }
});

renderer.start();

// Debug handle used by screenshots, smoke tests and later prompts.
window.TownSim = {
  renderer, terrain, seed, cameraControls, toolbar, quickbar, uiState,
  selectTool, handleAction,
  getActiveTool: () => uiState.tool,
};
console.info('Town Sim 2000 palette ready');

function isTyping(ev) {
  const tag = (ev.target?.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}
