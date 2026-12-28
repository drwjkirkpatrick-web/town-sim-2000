// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
import { initMenus } from './ui/menus.js';
import { generateTerrain } from './core/terrain.js';
import { CityRenderer } from './render/renderer.js';

const menubar = document.querySelector('#menubar');
const statusHint = document.querySelector('#status-hint');
const canvas = document.querySelector('#city-canvas');

initMenus(menubar, (action) => {
  window.dispatchEvent(new CustomEvent('town:action', { detail: { action } }));
});

window.addEventListener('town:action', (ev) => {
  const action = ev.detail.action;
  if (!window.__townHandlers?.[action]) {
    statusHint.textContent = `“${action.replaceAll('-', ' ')}” arrives in a later build prompt.`;
  }
});

// Placeholder chrome until the toolbar lands.
const toolbar = document.querySelector('#toolbar');
toolbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY TOOLS</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">PALETTE<br>IN STOCK<br>SOON</div>`;
const quickbar = document.querySelector('#quickbar');
quickbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY DESK</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">WINDOWS<br>ON ORDER</div>`;

// ---- World preview ---------------------------------------------------------
const seed = 2000;
const terrain = generateTerrain(seed);
const renderer = new CityRenderer(canvas);
renderer.setTerrain(terrain);
renderer.centerOn(17, 27, 0.95);
const placeholder = document.querySelector('#attract-placeholder');
if (placeholder) placeholder.remove();
renderer.start();

// Debug handle used by screenshots, smoke tests and later prompts.
window.TownSim = { renderer, terrain, seed };
console.info('Town Sim 2000 terrain preview ready');
