// Query inspection card with an Upgrade option for city buildings.
import { openModal, closeModal, button } from './modal.js';
import { inspectTile } from '../core/query.js';
import { upgradeBuilding } from '../core/actions.js';
import { buildingById } from '../core/state.js';

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

const BLOCK_LABELS = {
  'already-upgraded': 'Already upgraded',
  abandoned: 'Abandoned buildings cannot be upgraded',
  'under-construction': 'Finish construction first',
  'not-upgradable': 'This building has no upgrade',
  missing: 'Building not found',
};

export function openQueryCard(layer, { getState, tile, onChange } = {}) {
  const state = getState();
  let current = inspectTile(state, tile.x, tile.y);
  if (!current) return null;
  const wrap = el('div', 'query-body');
  const notice = el('p', 'query-notice');
  notice.hidden = true;
  let noticeText = '';
  const modal = openModal(layer, {
    title: `Query — ${tile.x}, ${tile.y}`, content: wrap, className: 'query-dialog', width: 470, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });
  function row(label, value, cls = '') {
    const r = el('div', `query-row ${cls}`.trim());
    r.append(el('span', 'query-label', label), el('span', 'query-value', value));
    return r;
  }
  function upgradePanel(b) {
    const panel = el('div', 'query-upgrade');
    const head = el('div', 'query-upgrade-head');
    head.append(el('strong', '', b.upgraded ? 'Upgraded building' : 'Upgrade available'));
    if (b.upgradeEffect) head.append(el('span', '', b.upgradeEffect));
    panel.append(head);
    if (!b.upgraded) {
      const reason = b.upgradeReason;
      const short = reason && reason !== 'no-money';
      const btn = button(`Upgrade — $${Number(b.upgradeCost).toLocaleString('en-US')}`, 'btn90 primary', () => doUpgrade(b.id));
      btn.disabled = !!short || state.money < b.upgradeCost;
      btn.dataset.action = 'upgrade-building';
      if (short) btn.title = BLOCK_LABELS[reason] || reason;
      panel.append(btn);
      if (short) panel.append(el('span', 'query-upgrade-hint', BLOCK_LABELS[reason] || reason));
      else if (state.money < b.upgradeCost) panel.append(el('span', 'query-upgrade-hint', `Need $${(b.upgradeCost - state.money).toLocaleString('en-US')} more.`));
    }
    return panel;
  }
  function doUpgrade(id) {
    const b = buildingById(state, id);
    const res = upgradeBuilding(state, b);
    if (res.ok) {
      noticeText = `Upgraded ${b.name} for $${res.cost.toLocaleString('en-US')}.`;
      onChange?.();
    } else {
      noticeText = `Cannot upgrade: ${BLOCK_LABELS[res.reason] || res.reason}.`;
    }
    current = inspectTile(state, tile.x, tile.y);
    render(current);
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
      grid.append(row('Status', b.upgraded ? 'Upgraded' : 'Standard'));
      if (b.residents) grid.append(row('Residents', String(b.residents)));
      if (b.jobs) grid.append(row('Jobs', String(b.jobs)));
      if (b.popCapacity) grid.append(row('Housing capacity', String(b.popCapacity)));
      if (b.jobCapacity) grid.append(row('Job capacity', String(b.jobCapacity)));
      if (b.output) grid.append(row('Output', `${b.output} MW`));
      if (b.capacity) grid.append(row('Water capacity', String(b.capacity)));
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
    if (info.building) wrap.append(upgradePanel(info.building));
    if (noticeText) { notice.textContent = noticeText; notice.hidden = false; wrap.append(notice); }
    const refl = el('p', 'query-reflection', `“${info.reflection}”`);
    wrap.append(refl);
  }
  render(current);
  return modal;
}
