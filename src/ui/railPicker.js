// Rail Department chooser: lay track or build a station.
import { openModal } from './modal.js';
import { iconCanvas } from './icons.js';
import { STATION } from '../core/catalog.js';

export function openRailPicker(layer, { onChoose, onCancel } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'picker-body';
  const intro = document.createElement('p');
  intro.className = 'dialog-intro';
  intro.textContent = 'Steel rails carry commuters past traffic. Lay track with the drag tool, then add a station so nearby neighbourhoods can catch the train.';
  wrap.append(intro);
  const grid = document.createElement('div');
  grid.className = 'plant-grid';
  let modal = null;
  const options = [
    { id: 'track', icon: 'rail', title: 'Lay Track', specs: '$20 per tile · bridge +$25', desc: 'Drag an L-shaped line of heavy rail. Track can cross water on a red truss bridge.', btn: 'Lay Track' },
    { id: 'station', icon: 'cityhall', title: STATION.name, specs: `$${STATION.cost.toLocaleString('en-US')} · $${STATION.upkeep}/mo · 2×2`, desc: 'A station gives nearby zones commute access within 3 tiles, lifts land value and relieves road traffic.', btn: 'Build Station' },
  ];
  for (const o of options) {
    const card = document.createElement('div');
    card.className = 'plant-card';
    card.dataset.rail = o.id;
    const head = document.createElement('div'); head.className = 'plant-head';
    head.append(iconCanvas(o.icon, 2));
    const title = document.createElement('div');
    const strong = document.createElement('strong'); strong.textContent = o.title;
    const specs = document.createElement('span'); specs.className = 'plant-specs'; specs.textContent = o.specs;
    title.append(strong, specs); head.append(title);
    const p = document.createElement('p'); p.textContent = o.desc;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn90 primary rail-pick';
    btn.dataset.rail = o.id; btn.textContent = o.btn;
    btn.addEventListener('click', () => modal?.close({ choice: o.id }));
    card.append(head, p, btn);
    grid.append(card);
  }
  wrap.append(grid);
  modal = openModal(layer, {
    title: 'Rail Department', content: wrap, className: 'rail-dialog', width: 560,
    footer: (() => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn90'; b.textContent = 'Cancel'; b.addEventListener('click', () => modal?.close()); return b; })(),
    onClose: (res) => { if (res?.choice) onChoose?.(res.choice); else onCancel?.(); },
  });
  return modal;
}
