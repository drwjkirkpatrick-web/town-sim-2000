// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
import { initMenus } from './ui/menus.js';
import { initCameraControls } from './ui/cameraControls.js';
import { generateTerrain } from './core/terrain.js';
import { CityRenderer } from './render/renderer.js';

const menubar = document.querySelector('#menubar');
const statusHint = document.querySelector('#status-hint');
const statusCoords = document.querySelector('#status-coords');
const canvas = document.querySelector('#city-canvas');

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
    if (hit) {
      const t = renderer.terrain;
      const i = hit.y * t.size + hit.x;
      const kind = t.water[i] ? 'Water' : t.beach[i] ? 'Beach' : 'Land';
      statusHint.textContent = `${kind}${t.tree[i] ? ' · Woods' : ''} · elevation ${hit.tile.elevation} — right-drag to pan, wheel to zoom.`;
    } else {
      statusHint.textContent = 'Right-drag to pan · wheel to zoom · Q/E rotate · arrows/WASD pan.';
    }
  },
});

// Actions wired so far (more arrive prompt by prompt).
const handlers = {
  'view-zoom-in': () => renderer.setZoom(renderer.camera.zoom * 1.15),
  'view-zoom-out': () => renderer.setZoom(renderer.camera.zoom / 1.15),
  'view-rotate-cw': () => renderer.rotate(1),
  'view-rotate-ccw': () => renderer.rotate(-1),
  'view-center': () => renderer.centerOn(terrain.center.x, terrain.center.y),
};
window.__townHandlers = handlers;

initMenus(menubar, (action) => {
  window.dispatchEvent(new CustomEvent('town:action', { detail: { action } }));
});
window.addEventListener('town:action', (ev) => {
  const action = ev.detail.action;
  if (handlers[action]) { handlers[action](); return; }
  statusHint.textContent = `“${action.replaceAll('-', ' ')}” arrives in a later build prompt.`;
});

// Placeholder chrome until the toolbar lands. innerHTML is safe here: static
// first-party strings only, never user input.
const toolbar = document.querySelector('#toolbar');
toolbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY TOOLS</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">PALETTE<br>IN STOCK<br>SOON</div>`;
const quickbar = document.querySelector('#quickbar');
quickbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY DESK</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">WINDOWS<br>ON ORDER</div>`;

renderer.start();

// Debug handle used by screenshots, smoke tests and later prompts.
window.TownSim = { renderer, terrain, seed, cameraControls };
console.info('Town Sim 2000 terrain preview ready');

function isTyping(ev) {
  const tag = (ev.target?.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}
