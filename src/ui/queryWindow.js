// Query inspection card.
import { openModal, closeModal, button } from './modal.js';
import { inspectTile } from '../core/query.js';

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

export function openQueryCard(layer, { getState, tile, onChange } = {}) {
  const state = getState();
  let current = inspectTile(state, tile.x, tile.y);
  if (!current) return null;
  const wrap = el('div', 'query-body');
  const modal = openModal(layer, {
    title: `Query — ${tile.x}, ${tile.y}`, content: wrap, className: 'query-dialog', width: 470, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });
  function row(label, value, cls = '') {
    const r = el('div', `query-row ${cls}`.trim());
    r.append(el('span', 'query-label', label), el('span', 'query-value', value));
    return r;
  }
  function render(info) {
    wrap.replaceChildren();
    const head = el('div', 'query-head');
    const terrain = info.kind === 'water' ? 'Open water' : info.kind === 'beach' ? 'Sandy shore' : `Land · elevation ${info.elevation}`;
    head.append(el('strong', '', info.building ? info.building.name : info.zoneKey ? `${info.zoneName} zone (${info.dense ? 'dense' : 'light'})` : terrain));
    head.append(el('span', '', `${info.x}, ${info.y}${info.tree ? ' · trees' : ''}`));
    wrap.append(head);
    const grid = el('div', 'query-grid');
    if (info.building) {
      const b = info.building;
      grid.append(row('Use', b.abandoned ? 'Abandoned' : b.construction > 0 ? `Under construction (${b.construction} mo)` : b.type === 'R' ? 'Residence' : b.type === 'C' ? 'Commercial' : b.type === 'I' ? 'Industry' : b.kind === 'plant' ? 'Power plant' : 'Civic service'));
      if (b.residents) grid.append(row('Residents', String(b.residents)));
      if (b.jobs) grid.append(row('Jobs', String(b.jobs)));
      if (b.output) grid.append(row('Output', `${b.output} MW`));
      if (b.upkeep) grid.append(row('Upkeep', `$${b.upkeep}/mo`));
      if (b.radius) grid.append(row('Coverage', `${b.radius} tiles`));
      grid.append(row('Age', `${b.age} month${b.age === 1 ? '' : 's'}`));
    } else if (info.zoneKey) {
      grid.append(row('Zone', `${info.zoneName} · ${info.dense ? 'dense' : 'light'}`));
      grid.append(row('Develops with', 'road, power' + (info.dense ? ', water' : '')));
    } else {
      grid.append(row('Terrain', terrain));
    }
    grid.append(row('Land value', `${info.landValue}/100`));
    grid.append(row('Pollution', `${info.pollution}`));
    grid.append(row('Crime', `${info.crime}`));
    grid.append(row('Education', `${info.education}`));
    grid.append(row('Health', `${info.health}`));
    grid.append(row('Police coverage', `${info.police}`));
    grid.append(row('Fire coverage', `${info.fire}`));
    grid.append(row('Transit', `${info.transit}`));
    grid.append(row('Power', info.building ? (info.building.powered ? 'Connected' : 'No power') : info.powered ? 'Live' : 'None'));
    grid.append(row('Water', info.building ? (info.building.watered ? 'Supplied' : 'Dry') : info.watered ? 'Mains nearby' : 'Not served'));
    if (info.road) grid.append(row('Traffic', `${info.traffic} connecting road${info.traffic === 1 ? '' : 's'}${info.bridge ? ' · bridge' : ''}`));
    if (info.rail) grid.append(row('Rail', 'Track'));
    if (info.wire) grid.append(row('Power line', 'Pylon'));
    if (info.pipe) grid.append(row('Water pipe', 'Main'));
    wrap.append(grid);
    const refl = el('p', 'query-reflection', `“${info.reflection}”`);
    wrap.append(refl);
  }
  render(current);
  return modal;
}
