// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
import { initMenus } from './ui/menus.js';

const app = document.querySelector('#app');
const menubar = document.querySelector('#menubar');
const statusHint = document.querySelector('#status-hint');

const menus = initMenus(menubar, (action) => {
  window.dispatchEvent(new CustomEvent('town:action', { detail: { action } }));
});

// Until the relevant prompt lands, tell the player what was clicked in the
// status strip instead of silently swallowing it.
window.addEventListener('town:action', (ev) => {
  const action = ev.detail.action;
  if (!window.__townHandlers?.[action]) {
    statusHint.textContent = `“${action.replaceAll('-', ' ')}” arrives in a later build prompt.`;
  }
});

// Placeholder chrome text until the toolbar and city renderer arrive.
const toolbar = document.querySelector('#toolbar');
toolbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY TOOLS</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">PALETTE<br>IN STOCK<br>SOON</div>`;
const quickbar = document.querySelector('#quickbar');
quickbar.innerHTML = `<div class="win-titlebar"><span class="win-title">CITY DESK</span></div><div class="win-body" style="font:700 9px var(--font-mono);color:#444;text-align:center;line-height:1.35">WINDOWS<br>ON ORDER</div>`;

if (document.querySelector('#attract-placeholder')) {
  // Placeholder stays visible until prompt 05 paints the real landscape.
}
console.info('Town Sim 2000 chrome ready');
