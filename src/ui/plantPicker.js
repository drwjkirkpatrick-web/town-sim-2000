// Power plant chooser. Each card shows the trade-off in plain numbers:
// price, output, monthly upkeep and pollution.
import { openModal, closeModal } from './modal.js';
import { PLANTS } from '../core/catalog.js';
import { iconCanvas } from './icons.js';

const money = n => `$${Number(n).toLocaleString('en-US')}`;

export function openPlantPicker(layer, { onChoose, onCancel } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'picker-body';
  const intro = document.createElement('p');
  intro.className = 'dialog-intro';
  intro.textContent = 'A town runs on watts. Coal is cheap and dirty, wind and solar are clean but small, and nuclear is a big bet. Pick a plant, then click a clear site on the map.';
  wrap.append(intro);

  const grid = document.createElement('div');
  grid.className = 'plant-grid';
  let modal = null;
  for (const p of PLANTS) {
    const card = document.createElement('div');
    card.className = 'plant-card';
    card.dataset.plant = p.id;
    const head = document.createElement('div');
    head.className = 'plant-head';
    const ic = iconCanvas('plant', 2);
    ic.style.borderLeft = `6px solid ${p.color}`;
    const title = document.createElement('div');
    const name = document.createElement('strong'); name.textContent = p.name;
    const specs = document.createElement('span'); specs.className = 'plant-specs';
    specs.textContent = `${p.output} MW · ${money(p.cost)}`;
    title.append(name, specs);
    head.append(ic, title);
    const desc = document.createElement('p'); desc.textContent = p.desc;
    const stats = document.createElement('div'); stats.className = 'plant-stats';
    const stat = (label, val) => { const s = document.createElement('span'); s.textContent = `${label}: ${val}`; return s; };
    stats.append(stat('Upkeep', `${money(p.upkeep)}/mo`), stat('Pollution', p.pollution === 0 ? 'none' : p.pollution >= 70 ? 'heavy' : p.pollution >= 5 ? 'low' : 'none'), stat('Footprint', `${p.w}×${p.h}`));
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn90 primary plant-pick'; btn.dataset.plant = p.id;
    btn.textContent = `Place ${p.short} Plant`;
    btn.setAttribute('aria-label', `Choose ${p.name}: ${p.output} MW for ${money(p.cost)}`);
    btn.addEventListener('click', () => { modal?.close({ plant: p.id }); });
    card.append(head, desc, stats, btn);
    grid.append(card);
  }
  wrap.append(grid);

  modal = openModal(layer, {
    title: 'Power Plant Catalog',
    content: wrap,
    footer: (() => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn90'; b.textContent = 'Cancel';
      b.addEventListener('click', () => modal?.close());
      return b;
    })(),
    className: 'plant-dialog',
    width: 760,
    onClose: (result) => {
      if (result?.plant) onChoose?.(PLANTS.find(p => p.id === result.plant));
      else onCancel?.();
    },
  });
  return modal;
}
