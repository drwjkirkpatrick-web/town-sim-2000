// The floating left-hand tool palette and the right-hand City Desk strip.
// Tool definitions live here as pure data so they can be unit-tested without a
// DOM; buildToolbar() paints them from the original pixel-icon set.
import { drawIcon, iconCanvas } from './icons.js';

const tip = (title, desc, cost = '') => ({ title, desc, cost });

export const TOOL_ROWS = [
  [
    { id: 'pointer', icon: 'pointer', name: 'Pointer', key: 'V', hint: 'Hover tiles. Hold Space and drag to pan.', ...tip('Pointer', 'Hover tiles and read the bottom strip. Space + drag pans the view.', 'Shortcut V') },
    { id: 'bulldoze', icon: 'bulldoze', name: 'Bulldozer', key: 'X', hint: 'Drag to clear tiles — $2 each.', ...tip('Bulldozer', 'Drag to clear zones, roads, wires, pipes and buildings. No refunds.', '$2 per tile') },
    { id: 'query', icon: 'query', name: 'Query', key: 'Q', hint: 'Click a tile to inspect it.', ...tip('Query Tool', 'Click any tile for an inspection card with land value, services and building facts.', 'Shortcut Q') },
  ],
  [
    { id: 'zone-r', icon: 'zone-r', name: 'Residential Zone', key: 'R', hint: 'Drag to zone homes — $5 light / $10 dense.', ...tip('Residential Zone', 'Homes for Sims. Drag a rectangle; needs road access and power. Light $5, dense $10 per tile.', '$5 / $10 per tile') },
    { id: 'zone-c', icon: 'zone-c', name: 'Commercial Zone', key: 'C', hint: 'Drag to zone shops and offices.', ...tip('Commercial Zone', 'Shops, cafés and offices. Drag a rectangle; needs road access and power.', '$5 / $10 per tile') },
    { id: 'zone-i', icon: 'zone-i', name: 'Industrial Zone', key: 'I', hint: 'Drag to zone factories — keep them apart from homes.', ...tip('Industrial Zone', 'Factories and warehouses. Adds jobs but also pollution and truck traffic.', '$5 / $10 per tile') },
  ],
  [
    { id: 'dense-toggle', icon: 'dense', name: 'Dense Zoning', action: 'toggle-dense', toggle: 'dense', hint: 'Switch zones between light and dense.', ...tip('Dense Zoning', 'When lit, R/C/I tools draw dense zones ($10/tile). Dense growth needs water and grows taller.', 'Toggle') },
    { id: 'road', icon: 'road', name: 'Road', key: 'O', hint: 'Drag to lay asphalt — $10/tile.', ...tip('Road', 'Drag an L-shaped path. Roads are required for zone growth and carry traffic. Bridges cost extra.', '$10 per tile · bridge +$15') },
    { id: 'rail', icon: 'rail', name: 'Rail', key: 'L', hint: 'Drag to lay rail — $20/tile.', ...tip('Rail', 'Heavy rail lines. Add a station nearby to unlock commute access and lift land value.', '$20 per tile · bridge +$25') },
  ],
  [
    { id: 'wire', icon: 'wire', name: 'Power Line', hint: 'Drag to string pylons — $5/tile.', ...tip('Power Line', 'Pylons carry power from a plant to zones. Each zoned tile must touch a powered line or plant.', '$5 per tile') },
    { id: 'power-plant', icon: 'plant', name: 'Power Plant', key: 'P', hint: 'Choose coal, oil, wind, solar or nuclear.', ...tip('Power Plant', 'Open the plant picker. Clean plants cost more; coal is cheap, strong and smoky.', 'From $1,500') },
    { id: 'pipe', icon: 'pipe', name: 'Water Pipe', hint: 'Drag to lay mains underground — $8/tile.', ...tip('Water Pipe', 'Underground mains. Connect a powered pump to pipes; pipes supply nearby buildings. Flip the Underground button to inspect.', '$8 per tile') },
  ],
  [
    { id: 'water-pump', icon: 'pump', name: 'Water Pump', hint: 'Place beside water — $250.', ...tip('Water Pump', 'Must sit within two tiles of water and be powered. Each pump adds water capacity.', '$250') },
    { id: 'water-tower', icon: 'tower', name: 'Water Tower', hint: 'Adds water storage — $500.', ...tip('Water Tower', 'Adds storage and a little capacity to the network. Must be powered.', '$500') },
    { id: 'park', icon: 'park', name: 'Park', hint: 'Places greenery — $100.', ...tip('Park', 'A pocket park. Lifts nearby land value and approval; small monthly upkeep.', '$100') },
  ],
  [
    { id: 'police', icon: 'police', name: 'Police Station', hint: 'Covers 8 tiles around — $500.', ...tip('Police Station', '2×2 building. Cuts crime within 8 tiles and adds monthly upkeep.', '$500') },
    { id: 'fire', icon: 'fire', name: 'Fire Station', hint: 'Fights fires within 8 tiles — $500.', ...tip('Fire Station', '2×2 building. Fire coverage slows and stops fires within 8 tiles.', '$500') },
    { id: 'school', icon: 'school', name: 'School', hint: 'Educates the town within 8 tiles — $600.', ...tip('School', '2×2 building. Raises education and land value within 8 tiles; supports high-tech industry.', '$600') },
  ],
  [
    { id: 'hospital', icon: 'hospital', name: 'Hospital', hint: 'Health coverage within 9 tiles — $800.', ...tip('Hospital', '2×2 building. Improves health and approval within 9 tiles.', '$800') },
    { id: 'stadium', icon: 'stadium', name: 'Stadium', hint: 'Large draw for tourists and locals — $3,000.', ...tip('Stadium', '3×3 landmark. Big approval and commercial demand boost within 12 tiles. Pricy to run.', '$3,000') },
    { id: 'raise', icon: 'raise', name: 'Raise Terrain', hint: 'Click or drag to raise land — $20/tile.', ...tip('Raise Terrain', 'Lifts land one step up to 7. Cannot raise occupied tiles, roads or shorelines.', '$20 per tile') },
  ],
  [
    { id: 'lower', icon: 'lower', name: 'Lower Terrain', hint: 'Click or drag to lower land — $20/tile.', ...tip('Lower Terrain', 'Drops land one step toward sea level. Buildings and roads must be cleared first.', '$20 per tile') },
    { id: 'tree', icon: 'tree', name: 'Plant Trees', hint: 'Adds woods — $10/tile.', ...tip('Plant Trees', 'Plant a tree on open grass. Adds a little land value and breaks up the grid.', '$10 per tile') },
    { id: 'water-tool', icon: 'water', name: 'Place Water', hint: 'Dig a pond — $30/tile.', ...tip('Place Water', 'Lower an empty tile to sea level and fill it with water. Makes waterfront lots desirable.', '$30 per tile') },
  ],
  [
    { id: 'zoom-in', icon: 'zoom-in', name: 'Zoom In', key: '+', action: 'view-zoom-in', hint: 'Zoom in.', ...tip('Zoom In', 'Step closer to the street. Shortcut +.') },
    { id: 'zoom-out', icon: 'zoom-out', name: 'Zoom Out', key: '-', action: 'view-zoom-out', hint: 'Zoom out.', ...tip('Zoom Out', 'See more of the region. Shortcut -.') },
    { id: 'rotate', icon: 'rotate', name: 'Rotate View', key: ']', action: 'view-rotate-cw', hint: 'Turn the city 90°.', ...tip('Rotate View', 'Turn the map 90° clockwise. Shortcut ] (or [ to go back).') },
  ],
  [
    { id: 'center', icon: 'center', name: 'Center on City', key: 'Home', action: 'view-center', hint: 'Jump back to the city centre.', ...tip('Center on City', 'Recentre the view on the founding basin. Shortcut Home.') },
    { id: 'underground', icon: 'layers', name: 'Underground View', action: 'toggle-underground', toggle: 'underground', hint: 'Show pipes and wires beneath the streets.', ...tip('Underground View', 'Toggle the underground layer: water pipes, pumps and power lines become the star.', 'Toggle') },
    { id: 'help', icon: 'book', name: "Mayor's Handbook", action: 'open-handbook', hint: 'Open the step-by-step handbook.', ...tip("Mayor's Handbook", 'Open the live checklist that teaches the city-building loop. Shortcut H.') },
  ],
];

export const QUICK_BUTTONS = [
  { action: 'open-minimap', icon: 'map', label: 'Map', title: 'City Map', desc: 'Open or close the minimap.' },
  { action: 'open-budget', icon: 'budget', label: 'Budget', title: 'Budget', desc: 'Taxes, department funding and bonds.' },
  { action: 'open-ordinances', icon: 'scroll', label: 'Laws', title: 'Ordinances', desc: 'City council programs and their trade-offs.' },
  { action: 'open-graphs', icon: 'graphs', label: 'Graphs', title: 'Graphs', desc: 'Population, funds, approval and RCI history.' },
  { action: 'open-newspaper', icon: 'newspaper', label: 'Paper', title: 'The Town Crier', desc: 'Read the latest edition.' },
  { action: 'open-save', icon: 'save', label: 'Save', title: 'Save / Load', desc: 'Save slots, autosave and city exchange.' },
  { action: 'open-cityhall', icon: 'cityhall', label: 'Hall', title: 'City Hall', desc: 'Approval rating and advisor notes.' },
  { action: 'open-handbook', icon: 'book', label: 'Guide', title: "Mayor's Handbook", desc: 'Step-by-step checklist for a new town.' },
];

export const ALL_TOOLS = TOOL_ROWS.flat();

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createTooltip(tooltipEl) {
  let workspace = tooltipEl?.parentElement || null;
  return {
    show(btn, data) {
      if (!tooltipEl || !data) return;
      workspace = tooltipEl.parentElement;
      tooltipEl.replaceChildren();
      const strong = el('strong', '', data.title || data.name);
      const desc = el('div', '', data.desc || data.hint || '');
      const cost = data.cost ? el('small', '', data.cost) : null;
      tooltipEl.append(strong, desc);
      if (cost) tooltipEl.append(cost);
      tooltipEl.hidden = false;
      if (workspace) {
        const wr = workspace.getBoundingClientRect();
        const br = btn.getBoundingClientRect();
        const tw = tooltipEl.offsetWidth || 210;
        const th = tooltipEl.offsetHeight || 60;
        let left = br.right - wr.left + 8;
        if (left + tw > wr.width - 6) left = Math.max(6, br.left - wr.left - tw - 8);
        let top = br.top - wr.top;
        if (top + th > wr.height - 8) top = Math.max(6, wr.height - th - 8);
        tooltipEl.style.left = `${Math.round(left)}px`;
        tooltipEl.style.top = `${Math.round(top)}px`;
      }
    },
    hide() { if (tooltipEl) tooltipEl.hidden = true; },
  };
}

export function buildToolbar(container, { onSelect, onAction, onToggle, tooltip }) {
  container.replaceChildren();
  const titlebar = el('div', 'win-titlebar');
  titlebar.append(el('span', 'win-title', 'CITY TOOLS'));
  container.append(titlebar);

  const grid = el('div', 'tool-grid');
  const buttons = new Map();
  const sepAfter = new Set([0, 1, 3, 6, 8]);
  TOOL_ROWS.forEach((row, rowIndex) => {
    for (const item of row) {
      const btn = el('button', 'tool-btn');
      btn.type = 'button';
      btn.dataset.tool = item.id;
      btn.dataset.shortcut = item.key || '';
      if (item.toggle) { btn.dataset.toggle = item.toggle; btn.setAttribute('aria-pressed', 'false'); }
      else if (item.action) btn.dataset.action = item.action;
      const shortcut = item.key ? ` (${item.key})` : '';
      btn.setAttribute('aria-label', `${item.name}${shortcut}: ${item.desc}`);
      btn.append(iconCanvas(item.icon, 2));
      if (item.toggle === 'dense') {
        const flag = el('span', 'dense-flag', 'L');
        btn.append(flag);
      }
      btn.addEventListener('click', () => {
        if (item.toggle) onToggle?.(item.toggle, item);
        else if (item.action) onAction?.(item.action, item);
        else onSelect?.(item);
      });
      btn.addEventListener('pointerenter', () => tooltip?.show(btn, item));
      btn.addEventListener('pointerleave', () => tooltip?.hide());
      btn.addEventListener('focus', () => tooltip?.show(btn, item));
      btn.addEventListener('blur', () => tooltip?.hide());
      grid.append(btn);
      buttons.set(item.id, btn);
    }
    if (sepAfter.has(rowIndex) && rowIndex < TOOL_ROWS.length - 1) {
      grid.append(el('div', 'tool-sep'));
    }
  });
  container.append(grid);

  const rci = el('div', 'rci-panel');
  rci.setAttribute('role', 'img');
  rci.setAttribute('aria-label', 'RCI demand: residential, commercial and industrial');
  rci.append(el('div', 'rci-title', 'RCI DEMAND'));
  const bars = el('div', 'rci-bars');
  for (const [key, cls] of [['R', 'r'], ['C', 'c'], ['I', 'i']]) {
    const col = el('div', `rci-col ${cls}`);
    const bar = el('div', 'rci-bar up');
    bar.dataset.rci = key;
    col.append(bar, el('span', 'rci-label', key));
    bars.append(col);
  }
  rci.append(bars);
  container.append(rci);

  const api = {
    buttons,
    setActive(id) {
      for (const [key, btn] of buttons) {
        if (btn.dataset.tool !== undefined && !btn.dataset.action) {
          const on = key === id;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
      }
    },
    setDense(on) {
      const btn = buttons.get('dense-toggle');
      if (!btn) return;
      btn.classList.toggle('active', !!on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      const flag = btn.querySelector('.dense-flag');
      if (flag) flag.textContent = on ? 'D' : 'L';
      const item = ALL_TOOLS.find(t => t.id === 'dense-toggle');
      tooltip?.show(btn, { ...item, desc: on ? 'Dense zoning is ON: R/C/I tools draw $10 dense zones.' : 'Dense zoning is OFF: R/C/I tools draw $5 light zones.' });
    },
    setUnderground(on) {
      const btn = buttons.get('underground');
      if (!btn) return;
      btn.classList.toggle('active', !!on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    },
    setRCI(demand = { R: 0, C: 0, I: 0 }) {
      for (const key of ['R', 'C', 'I']) {
        const bar = bars.querySelector(`[data-rci="${key}"]`);
        if (!bar) continue;
        const v = Math.max(-100, Math.min(100, Number(demand[key]) || 0));
        const px = Math.max(2, Math.round(Math.abs(v) / 100 * 21));
        bar.classList.toggle('up', v >= 0);
        bar.classList.toggle('down', v < 0);
        bar.style.height = `${px}px`;
        bar.title = `${key} demand ${v >= 0 ? '+' : ''}${Math.round(v)}`;
      }
      rci.setAttribute('aria-label', `RCI demand: residential ${Math.round(demand.R || 0)}, commercial ${Math.round(demand.C || 0)}, industrial ${Math.round(demand.I || 0)}`);
    },
  };
  api.setActive('pointer');
  api.setRCI({ R: 34, C: 28, I: 22 });
  return api;
}

export function buildQuickbar(container, { onAction, tooltip }) {
  container.replaceChildren();
  const titlebar = el('div', 'win-titlebar');
  titlebar.append(el('span', 'win-title', 'CITY DESK'));
  container.append(titlebar);
  const grid = el('div', 'quick-grid');
  for (const q of QUICK_BUTTONS) {
    const btn = el('button', 'quick-btn');
    btn.type = 'button';
    btn.dataset.action = q.action;
    btn.setAttribute('aria-label', `${q.title}: ${q.desc}`);
    btn.append(iconCanvas(q.icon, 1.5));
    btn.append(el('span', '', q.label));
    btn.addEventListener('click', () => onAction?.(q.action));
    btn.addEventListener('pointerenter', () => tooltip?.show(btn, q));
    btn.addEventListener('pointerleave', () => tooltip?.hide());
    btn.addEventListener('focus', () => tooltip?.show(btn, q));
    btn.addEventListener('blur', () => tooltip?.hide());
    grid.append(btn);
  }
  container.append(grid);
  return { buttons: [...grid.children] };
}
