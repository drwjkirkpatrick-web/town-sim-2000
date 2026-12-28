// Minimap: live top-down map with layer modes and click-to-centre.
import { screenToTile, TILE_W, TILE_H } from '../core/iso.js';
import { ZONE } from '../core/catalog.js';

export function minimapPixelToTile(px, py, width, height, size) {
  const x = Math.max(0, Math.min(size - 1, Math.floor(px / width * size)));
  const y = Math.max(0, Math.min(size - 1, Math.floor(py / height * size)));
  return { x, y };
}

export function minimapColor(state, x, y, layer = 'zones') {
  const i = y * state.size + x;
  const t = state.tiles[i];
  const water = state.terrain.water[i];
  if (water) return '#1c4fc9';
  if (layer === 'power') {
    if (t.wire) return state._power?.active?.[i] ? '#ffe066' : '#7a7f88';
    if (!(t.zone || t.building != null)) return '#3b6a3b';
    return state._power?.tileGrid?.[i] && !state._power?.shortage ? '#4fcf6a' : '#b84235';
  }
  if (layer === 'water') {
    if (t.pipe) return state._water?.active?.[i] ? '#59d4ff' : '#7a8aa3';
    if (!(t.zone || t.building != null)) return '#3b6a3b';
    return state._water?.tileGrid?.[i] && !state._water?.shortage ? '#72c8ff' : '#d18b25';
  }
  if (t.building != null) {
    const b = state.buildings.find(b => b.id === t.building);
    if (b?.abandoned) return '#4a4038';
    if (b?.kind === 'park') return '#2f9a45';
    if (b?.kind === 'plant') return '#8c6a4a';
    return b?.type === 'R' ? '#e4d49a' : b?.type === 'C' ? '#9fc3f4' : b?.type === 'I' ? '#c9a15c' : '#f2c14e';
  }
  if (t.road) return '#c9c6b6';
  if (t.rail) return '#4a3424';
  if (t.zone === ZONE.R) return '#3a9b48';
  if (t.zone === ZONE.C) return '#3f6fd4';
  if (t.zone === ZONE.I) return '#d5a52e';
  if (state.terrain.beach[i]) return '#d8c37c';
  const h = state.terrain.height[i];
  return h === 0 ? '#5f8f42' : h <= 2 ? '#6c9c4a' : '#84aa55';
}

export function initMinimap(container, { getState, getRenderer, onCenter } = {}) {
  container.replaceChildren();
  const bar = document.createElement('div'); bar.className = 'win-titlebar';
  bar.append(Object.assign(document.createElement('span'), { className: 'win-title', textContent: 'CITY MAP' }));
  const collapse = document.createElement('button'); collapse.type = 'button'; collapse.className = 'win-close minimap-collapse';
  collapse.textContent = '–'; collapse.setAttribute('aria-label', 'Collapse minimap');
  bar.append(collapse);
  const body = document.createElement('div'); body.className = 'minimap-body';
  const canvas = document.createElement('canvas'); canvas.id = 'minimap-canvas'; canvas.width = 162; canvas.height = 112;
  canvas.setAttribute('aria-label', 'City minimap. Click to jump the camera.');
  const row = document.createElement('div'); row.className = 'minimap-row';
  const layer = document.createElement('select'); layer.className = 'minimap-layer'; layer.setAttribute('aria-label', 'Minimap layer');
  for (const [v, l] of [['zones', 'Zones'], ['power', 'Power'], ['water', 'Water']]) { const o = document.createElement('option'); o.value = v; o.textContent = l; layer.append(o); }
  const hint = document.createElement('span'); hint.className = 'minimap-hint'; hint.textContent = 'Click to jump';
  row.append(layer, hint);
  body.append(canvas, row);
  container.append(bar, body);

  let collapsed = false;
  collapse.addEventListener('click', () => { collapsed = !collapsed; body.hidden = collapsed; collapse.textContent = collapsed ? '+' : '–'; collapse.setAttribute('aria-label', collapsed ? 'Expand minimap' : 'Collapse minimap'); });
  layer.addEventListener('change', () => update());

  const ctx = canvas.getContext('2d');
  function update() {
    const state = getState?.(); if (!state) return;
    const size = state.size, cw = canvas.width, ch = canvas.height;
    ctx.imageSmoothingEnabled = false;
    const px = cw / size, py = ch / size;
    const mode = layer.value;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      ctx.fillStyle = minimapColor(state, x, y, mode);
      ctx.fillRect(Math.floor(x * px), Math.floor(y * py), Math.ceil(px), Math.ceil(py));
    }
    const r = getRenderer?.();
    if (r) {
      const t = screenToTile(r.camera.x, r.camera.y, { size, rot: r.camera.rot });
      const viewW = Math.max(4, Math.round(r.cssW / (r.camera.zoom * TILE_W) * 2.2));
      const viewH = Math.max(3, Math.round(r.cssH / (r.camera.zoom * TILE_H) * 1.2));
      const rx = Math.max(0, (t.x - viewW / 2) * px), ry = Math.max(0, (t.y - viewH / 2) * py);
      const rw = Math.min(cw - rx, viewW * px), rh = Math.min(ch - ry, viewH * py);
      ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.strokeRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(rx, ry, rw, rh);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(Math.round((t.x + 0.5) * px - 1.5), Math.round((t.y + 0.5) * py - 1.5), 3, 3);
    }
  }
  function clickAt(ev) {
    const state = getState?.(); if (!state) return;
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width * canvas.width;
    const y = (ev.clientY - rect.top) / rect.height * canvas.height;
    const tile = minimapPixelToTile(x, y, canvas.width, canvas.height, state.size);
    const r = getRenderer?.();
    r?.centerOn(tile.x, tile.y, r.camera.zoom);
    onCenter?.(tile);
    update();
  }
  let dragging = false;
  canvas.addEventListener('pointerdown', (ev) => { dragging = true; canvas.setPointerCapture(ev.pointerId); clickAt(ev); });
  canvas.addEventListener('pointermove', (ev) => { if (dragging) clickAt(ev); });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  return {
    update, layerSelect: layer,
    setCollapsed(on) { collapsed = !!on; body.hidden = collapsed; collapse.textContent = collapsed ? '+' : '–'; },
    isCollapsed: () => collapsed,
  };
}
