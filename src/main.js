// Town Sim 2000 bootstrap. Each build prompt adds one layer; this file stays
// the thin wiring point between the pure city rules, renderer and UI.
import { initMenus } from './ui/menus.js';
import { initCameraControls } from './ui/cameraControls.js';
import { buildToolbar, buildQuickbar, createTooltip, ALL_TOOLS } from './ui/toolbar.js';
import { buildHud } from './ui/hud.js';
import { initTitleScreen } from './ui/title.js';
import { openNewCityDialog } from './ui/newCityDialog.js';
import { openModal, closeModal, closeAllModals, button } from './ui/modal.js';
import { openSaveWindow } from './ui/saveWindow.js';
import { openBudgetWindow } from './ui/budgetWindow.js';
import { openOrdinanceWindow } from './ui/ordinanceWindow.js';
import { openCityHall } from './ui/cityHall.js';
import { openNewspaperWindow } from './ui/newspaperWindow.js';
import { initMinimap } from './ui/minimap.js';
import { openQueryCard } from './ui/queryWindow.js';
import { openGraphsWindow } from './ui/graphsWindow.js';
import { recordHistory } from './core/history.js';
import { createSoundEngine } from './audio/sound.js';
import { openOptionsWindow } from './ui/optionsWindow.js';
import { openHandbook } from './ui/handbook.js';
import { updateTutorial, markTutorial } from './core/tutorial.js';
import { setupScenario, evaluateScenario, scenarioGoalText } from './core/scenarios.js';
import { checkMilestones, milestoneList } from './core/milestones.js';
import { openPlantPicker } from './ui/plantPicker.js';
import { openRailPicker } from './ui/railPicker.js';
import { initToolController } from './ui/toolController.js';
import { createCityState } from './core/state.js';
import { applyDrag } from './core/placement.js';
import { undo, placeBuilding } from './core/actions.js';
import { computePower } from './core/power.js';
import { computeWater, isNearWater } from './core/water.js';
import { updateDemand } from './core/demand.js';
import { computeFields } from './core/fields.js';
import { computePopulationSnapshot, updatePopulation } from './core/population.js';
import { monthlyBudget, projectBudget } from './core/budget.js';
import { updateOrdinances } from './core/ordinances.js';
import { computeApproval } from './core/approval.js';
import { createRng } from './core/rng.js';
import { DIFFICULTY } from './core/catalog.js';
import { igniteRandomBuilding, dispatchEmergency, spreadFires, rollFireIgnition, triggerRandomHazard, triggerTornado, triggerEarthquake, triggerFlood, triggerMeteor } from './core/disasters.js';
import { publishIssue, publishExtra, ensureIssue, latestIssue } from './core/newspaper.js';
import { runGrowthTick } from './core/growth.js';
import { PUMP, WATER_TOWER, SERVICE_BY_ID, STATION } from './core/catalog.js';
import { PLANT_BY_ID } from './core/catalog.js';
import { foundCity, hasSavedCity, randomCityName } from './core/founding.js';
import { autosave, latestSave, loadFromSlot, saveToSlot, listSlots, deleteSlot, exportCity, importCity } from './core/save.js';
import { createClock, advanceClock, setSpeed, togglePause, formatGameDate, speedLabel } from './core/clock.js';
import { CityRenderer } from './render/renderer.js';
import { loadRenderAssets } from './render/renderAssets.js';
import { clearSpriteCache } from './render/buildingSprites.js';
import { applyRenderedTrees } from './render/sprites.js';

const menubar = document.querySelector('#menubar');
const statusHint = document.querySelector('#status-hint');
const statusTool = document.querySelector('#status-tool');
const statusCoords = document.querySelector('#status-coords');
const titleReadout = document.querySelector('#title-readout');
const titleScreenEl = document.querySelector('#title-screen');
const modalLayer = document.querySelector('#modal-layer');
const canvas = document.querySelector('#city-canvas');
const tooltipEl = document.querySelector('#tooltip');

// ---- World + state ---------------------------------------------------------
// A showcase town supplies the live backdrop for the title screen. Starting a
// real game swaps in the player's city state and terrain.
let state = createCityState({ name: 'Lakeview', seed: 2000, difficulty: 'easy', money: 20000 });
let stateView = {
  renderer: null,
};

computePower(state); computeWater(state); computePopulationSnapshot(state); computeFields(state); updateDemand(state);
const DEFAULT_VIEW_ZOOM = 1.15;
const renderer = new CityRenderer(canvas);
renderer.setState(state);
renderer.centerOn(17, 27, DEFAULT_VIEW_ZOOM);
const placeholder = document.querySelector('#attract-placeholder');
if (placeholder) placeholder.remove();

function formatMoney(n) {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? '-$' : '$'}${Math.abs(v).toLocaleString('en-US')}`;
}

function updateChrome() {
  const d = formatGameDate(state.startYear, state.monthIndex);
  titleReadout.textContent = `${d.label} · ${state.name} · ${formatMoney(state.money)}`;
  toolbar?.setRCI?.(state.demand);
  hud?.update?.(state);
  minimap?.update?.();
  const goalCell = document.querySelector('#hud-goal-cell');
  if (goalCell) { const ev = evaluateScenario(state); goalCell.hidden = ev.id === 'freeplay'; const gv = document.querySelector('#hud-goal-value'); if (gv) gv.textContent = scenarioGoalText(state); }
}

// ---- Camera controls -------------------------------------------------------
let shiftHeld = false;
window.addEventListener('keydown', (ev) => { if (ev.key === 'Shift') shiftHeld = true; });
window.addEventListener('keyup', (ev) => { if (ev.key === 'Shift') shiftHeld = false; });
window.addEventListener('blur', () => { shiftHeld = false; });

const cameraControls = initCameraControls({
  canvas,
  renderer,
  statusCoords,
  isPanModifier: () => shiftHeld,
  onHover: (hit) => {
    if (uiState.tool !== 'pointer') return;
    if (hit) {
      const t = state.terrain;
      const i = hit.y * t.size + hit.x;
      const kind = t.water[i] ? 'Water' : t.beach[i] ? 'Beach' : 'Land';
      statusHint.textContent = `${kind}${t.tree[i] ? ' · Woods' : ''} · elevation ${hit.tile.elevation} — right-drag to pan, wheel to zoom.`;
    } else {
      statusHint.textContent = 'Right-drag to pan · wheel to zoom · [ ] rotate · Home centres · arrows/WASD pan.';
    }
  },
});

// ---- Building tools on the canvas ------------------------------------------
// `supportedTools` grows prompt by prompt; anything not yet wired gives a
// friendly status message instead of silently failing.
const supportedTools = new Set(['road', 'wire', 'pipe', 'zone-r', 'zone-c', 'zone-i', 'raise', 'lower', 'tree', 'water-tool']);
const toolController = initToolController({
  canvas,
  renderer,
  getState: () => state,
  getUiState: () => uiState,
  onPreview: (info) => {
    const item = toolById.get(info.tool);
    const cost = formatMoney(info.cost);
    statusHint.textContent = `${item?.name || info.tool}: ${info.cells} tile${info.cells === 1 ? '' : 's'} · ${cost}${info.affordable ? '' : ' — not enough funds'}`;
  },
  onApply: ({ tool, start, end, dense, anchor }) => {
    if (tool === 'query') { openQueryAt(anchor || end); return; }
    if (tool === 'power-plant') {
      placeChosenPlant(anchor || end);
      return;
    }
    if (tool === 'water-pump' || tool === 'water-tower') {
      placeWaterBuilding(tool, anchor || end);
      return;
    }
    if (tool === 'rail-station') {
      placeStation(anchor || end);
      return;
    }
    if (SERVICE_BY_ID[tool]) {
      placeServiceBuilding(tool, anchor || end);
      return;
    }
    if (!supportedTools.has(tool)) {
      const item = toolById.get(tool);
      statusHint.textContent = `${item?.name || tool} arrives in a later build prompt.`;
      return;
    }
    const res = applyDrag(state, tool, start, end, { dense });
    refreshUtilities();
    updateChrome();
    renderer.render();
    if (res.placed > 0) {
      const item = toolById.get(tool);
      const extra = res.stopped ? ' Funds ran out.' : '';
      sound.play(tool === 'bulldoze' ? 'bulldoze' : 'build');
      statusHint.textContent = `${item?.name || tool}: placed ${res.placed} tile${res.placed === 1 ? '' : 's'} for ${formatMoney(res.cost)}.${extra}`;
    } else {
      const why = Object.keys(res.reasons)[0] || 'nothing to do';
      const labels = { occupied: 'blocked by a building', water: 'cannot build there', 'no-money': 'not enough funds', 'out-of-bounds': 'outside the map', 'max-height': 'already at maximum height', 'min-height': 'already at sea level', paved: 'paved land cannot be reshaped', zoned: 'land is zoned' };
      sound.play('error');
      statusHint.textContent = `Nothing changed — ${labels[why] || why}.`;
    }
  },
});

// ---- Tool palette + City Desk ---------------------------------------------
const tooltip = createTooltip(tooltipEl);
const uiState = { tool: 'pointer', dense: false, underground: false, plantId: null, footprint: null, fixedCost: null, validator: null };
const toolById = new Map(ALL_TOOLS.map(t => [t.id, t]));

function setStatusForTool(item) {
  statusTool.textContent = item.name;
  statusHint.textContent = item.hint;
  sound.play('click');
  canvas.classList.toggle('tool-cursor', item.id !== 'pointer');
}

const toolbar = buildToolbar(document.querySelector('#toolbar'), {
  tooltip,
  onSelect: (item) => selectTool(item.id),
  onToggle: (which) => {
    if (which === 'dense') {
      uiState.dense = !uiState.dense;
      toolbar.setDense(uiState.dense);
      statusHint.textContent = uiState.dense
        ? 'Dense zoning ON — R/C/I tools now draw tall, water-hungry districts ($10/tile).'
        : 'Light zoning ON — R/C/I tools draw low neighbourhoods ($5/tile).';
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

// ---- HUD + simulation clock -----------------------------------------------
window.addEventListener('town:cancel-tool', () => toolController.cancel());
const hud = buildHud(document.querySelector('#hud'), {
  onSpeed: (speed) => setGameSpeed(speed),
  onOverlay: (value) => { renderer.overlay = value || null; renderer.render(); },
});
const clock = createClock(0, 1);
hud.setSpeed(1);
uiState.speed = 1;
const minimap = initMinimap(document.querySelector('#minimap-window'), { getState: () => state, getRenderer: () => renderer });
const sound = createSoundEngine({ storage: globalThis.localStorage });
let audioUnlocked = false;
function unlockAudio() { if (audioUnlocked) return; audioUnlocked = true; sound.ensure(); }
window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true });
window.addEventListener('keydown', unlockAudio, { capture: true, once: true });
setInterval(() => minimap.update(), 250);
setInterval(() => { if (!uiState.perf) return; const el = document.querySelector('#perf-readout'); if (el) { const p = renderer.perf; el.textContent = `${(1000 / Math.max(1, p.avgMs || 16.7)).toFixed(0)} FPS · ${p.avgMs.toFixed(1)} ms · ${p.items} items · ${renderer.treeSprites?.length || 0} tree sprites`; } }, 500);

function setGameSpeed(speed) {
  const next = setSpeed(clock, speed);
  hud.setSpeed(next);
  uiState.speed = next;
  statusHint.textContent = next === 0 ? 'Simulation paused. Press Space to resume.' : `Simulation speed: ${speedLabel(next)}.`;
  window.dispatchEvent(new CustomEvent('town:speed', { detail: { speed: next } }));
}

function selectTool(id) {
  if (id === 'power-plant') { openPlantFlow(); return; }
  if (id === 'rail') { openRailFlow(); return; }
  const item = toolById.get(id);
  if (!item || item.action || item.toggle) return;
  uiState.tool = id;
  uiState.plantId = null; uiState.footprint = null; uiState.fixedCost = null; uiState.validator = null;
  if (id === 'water-pump' || id === 'water-tower') {
    const spec = id === 'water-pump' ? PUMP : WATER_TOWER;
    uiState.footprint = { w: 1, h: 1 };
    uiState.fixedCost = spec.cost;
    if (id === 'water-pump') uiState.validator = (st, a) => isNearWater(st, a.x, a.y, 2);
    renderer.preview = null; renderer.hover = null;
    toolbar.setActive(id);
    canvas.classList.add('tool-cursor');
    statusTool.textContent = spec.name;
    statusHint.textContent = id === 'water-pump'
      ? `Water Pump: click a land tile within 2 tiles of water — ${formatMoney(spec.cost)}. Needs power to pump.`
      : `Water Tower: click a tile to add 80 gallons of storage — ${formatMoney(spec.cost)}. Needs power.`;
    return;
  }
  if (SERVICE_BY_ID[id]) {
    const spec = SERVICE_BY_ID[id];
    uiState.footprint = { w: spec.w, h: spec.h };
    uiState.fixedCost = spec.cost;
    renderer.preview = null; renderer.hover = null;
    toolbar.setActive(id);
    canvas.classList.add('tool-cursor');
    statusTool.textContent = spec.name;
    statusHint.textContent = `${spec.name}: click a clear ${spec.w}×${spec.h} site — ${formatMoney(spec.cost)} + ${formatMoney(spec.upkeep)}/mo.`;
    return;
  }
  renderer.preview = null;
  renderer.hover = null;
  toolbar.setActive(id);
  setStatusForTool(item);
  if (id === 'pointer') {
    statusHint.textContent = 'Right-drag to pan · wheel to zoom · hover a tile to read it.';
  }
  window.dispatchEvent(new CustomEvent('town:tool', { detail: { tool: id, dense: uiState.dense } }));
}

function openPlantFlow() {
  openPlantPicker(modalLayer, {
    onChoose: (plant) => {
      if (!plant) return;
      uiState.tool = 'power-plant';
      uiState.plantId = plant.id;
      uiState.footprint = { w: plant.w, h: plant.h };
      uiState.fixedCost = plant.cost; uiState.validator = null;
      toolbar.setActive('power-plant');
      canvas.classList.add('tool-cursor');
      statusTool.textContent = plant.name;
      statusHint.textContent = `${plant.name}: click a clear ${plant.w}×${plant.h} site — ${formatMoney(plant.cost)} (${plant.output} MW).`;
    },
    onCancel: () => { statusHint.textContent = 'Plant catalog closed. Pick another tool or try again.'; },
  });
}

function placeChosenPlant(anchor) {
  const plant = PLANT_BY_ID[uiState.plantId];
  if (!plant) { openPlantFlow(); return; }
  const res = placeBuilding(state, {
    ...plant, kind: 'plant', type: 'plant', name: plant.name, source: plant.id,
    output: plant.output, upkeep: plant.upkeep, pollution: plant.pollution, zone: null,
  }, anchor.x, anchor.y);
  if (!res.ok) {
    const labels = { occupied: 'that site is already built on', water: 'plants cannot stand in water', beach: 'the shoreline is too soft to build on', paved: 'that site has road or rail', 'no-money': 'not enough funds', 'out-of-bounds': 'the footprint hangs off the map' };
    statusHint.textContent = `Cannot place ${plant.name} — ${labels[res.reason] || res.reason}.`;
    return;
  }
  refreshUtilities();
  const p = state._power;
  updateChrome();
  renderer.render();
  sound.play('build');
  statusHint.textContent = `${plant.name} online: ${p.capacity} MW capacity, ${p.load} MW load. String power lines to your zones.`;
  window.dispatchEvent(new CustomEvent('town:building-placed', { detail: { state, building: res.building } }));
}

function openQueryAt(tile) {
  if (!tile) return;
  return openQueryCard(modalLayer, {
    getState: () => state,
    tile,
    onChange: () => { refreshUtilities(); updateChrome(); renderer.render(); },
  });
}

function openRailFlow() {
  openRailPicker(modalLayer, {
    onChoose: (choice) => {
      if (choice === 'track') {
        uiState.tool = 'rail'; uiState.footprint = null; uiState.fixedCost = null; uiState.validator = null;
        renderer.preview = null; renderer.hover = null;
        toolbar.setActive('rail'); canvas.classList.add('tool-cursor');
        statusTool.textContent = 'Rail'; statusHint.textContent = 'Rail: drag an L-shaped line of track — $20/tile, bridges +$25.';
      } else {
        uiState.tool = 'rail-station';
        uiState.footprint = { w: STATION.w, h: STATION.h };
        uiState.fixedCost = STATION.cost; uiState.validator = null;
        renderer.preview = null; renderer.hover = null;
        toolbar.setActive('rail'); canvas.classList.add('tool-cursor');
        statusTool.textContent = STATION.name;
        statusHint.textContent = `Train Station: click a clear 2×2 site — ${formatMoney(STATION.cost)} + ${formatMoney(STATION.upkeep)}/mo.`;
      }
    },
    onCancel: () => { statusHint.textContent = 'Rail Department closed. Pick another tool or try again.'; },
  });
}

function placeStation(anchor) {
  const res = placeBuilding(state, {
    ...STATION, kind: 'rail-station', type: 'transit', name: STATION.name, source: 'station',
    zone: 'transit', upkeep: STATION.upkeep, radius: STATION.radius,
  }, anchor.x, anchor.y);
  if (!res.ok) {
    const labels = { occupied: 'that site is already built on', water: 'stations cannot stand in water', beach: 'the shoreline is too soft to build on', paved: 'that site has road or rail', 'no-money': 'not enough funds', 'out-of-bounds': 'the footprint hangs off the map' };
    statusHint.textContent = `Cannot place ${STATION.name} — ${labels[res.reason] || res.reason}.`;
    return;
  }
  refreshUtilities(); updateChrome(); renderer.render();
  statusHint.textContent = `${STATION.name} opened — nearby zones within 3 tiles gain rail commute access.`;
  window.dispatchEvent(new CustomEvent('town:building-placed', { detail: { state, building: res.building } }));
}

function placeWaterBuilding(tool, anchor) {
  const spec = tool === 'water-pump' ? PUMP : WATER_TOWER;
  if (tool === 'water-pump' && !isNearWater(state, anchor.x, anchor.y, 2)) {
    statusHint.textContent = 'A water pump must sit within 2 tiles of open water.';
    return;
  }
  const res = placeBuilding(state, {
    ...spec, kind: spec.kind, type: 'water', name: spec.name, source: spec.id,
    zone: null, output: 0, radius: 0,
  }, anchor.x, anchor.y);
  if (!res.ok) {
    const labels = { occupied: 'that tile is already built on', water: 'pumps belong on land beside water', beach: 'the sand is too soft to build on', paved: 'that tile has road or rail', 'no-money': 'not enough funds', 'out-of-bounds': 'outside the map' };
    statusHint.textContent = `Cannot place ${spec.name} — ${labels[res.reason] || res.reason}.`;
    return;
  }
  refreshUtilities(); updateChrome(); renderer.render();
  const w = state._water;
  const powerNote = res.building.powered ? '' : ' It needs a powered connection before it can pump.';
  statusHint.textContent = `${spec.name} built. Water capacity ${w.capacity} gal, demand ${w.load}.${powerNote}`;
  window.dispatchEvent(new CustomEvent('town:building-placed', { detail: { state, building: res.building } }));
}

function placeServiceBuilding(tool, anchor) {
  const spec = SERVICE_BY_ID[tool];
  if (!spec) return;
  const res = placeBuilding(state, {
    ...spec, kind: spec.kind, type: 'service', name: spec.name, source: spec.id,
    zone: spec.zone || null, upkeep: spec.upkeep, radius: spec.radius,
  }, anchor.x, anchor.y);
  if (!res.ok) {
    const labels = { occupied: 'that site is already built on', water: 'services cannot stand in water', beach: 'the shoreline is too soft to build on', paved: 'that site has road or rail', 'no-money': 'not enough funds', 'out-of-bounds': 'the footprint hangs off the map' };
    statusHint.textContent = `Cannot place ${spec.name} — ${labels[res.reason] || res.reason}.`;
    return;
  }
  refreshUtilities(); updateChrome(); renderer.render();
  sound.play('cash');
  statusHint.textContent = `${spec.name} opened — ${formatMoney(spec.cost)} spent, ${formatMoney(spec.upkeep)}/mo upkeep. ${spec.desc}`;
  window.dispatchEvent(new CustomEvent('town:building-placed', { detail: { state, building: res.building } }));
}

function toggleUnderground() {
  uiState.underground = !uiState.underground;
  toolbar.setUnderground(uiState.underground);
  renderer.underground = uiState.underground;
  const banner = document.querySelector('#view-banner');
  if (banner) banner.hidden = !uiState.underground;
  renderer.render();
  statusHint.textContent = uiState.underground
    ? 'Underground view ON — bright pipes are fed by a powered pump; dim pipes are dry or disconnected.'
    : 'Underground view OFF.';
}

// ---- Title screen + New City ----------------------------------------------
let titleIsOpen = true;

function applyStateToView(next, { zoom = DEFAULT_VIEW_ZOOM, center = null } = {}) {
  state = next;
  refreshUtilities();
  renderer.setState(state);
  const c = center || state.terrain.center;
  renderer.centerOn(c.x, c.y, zoom);
  updateChrome();
}

function flashLed() {
  const led = document.querySelector('#autosave-led');
  if (!led) return;
  led.classList.add('flash');
  clearTimeout(flashLed._t);
  flashLed._t = setTimeout(() => led.classList.remove('flash'), 650);
}

function refreshUtilities() {
  computePower(state);
  computeWater(state);
  computePopulationSnapshot(state);
  updateTutorial(state);
  updateOrdinances(state);
  computeFields(state);
  computeApproval(state);
  updateDemand(state);
}

function startCity(next, { loaded = false, source = null } = {}) {
  closeAllModals();
  title.hide();
  titleIsOpen = false;
  applyStateToView(next, { zoom: loaded ? renderer.camera.zoom : DEFAULT_VIEW_ZOOM });
  if (!loaded) renderer.centerOn(state.terrain.center.x, state.terrain.center.y, DEFAULT_VIEW_ZOOM);
  uiState.dense = false; uiState.underground = false;
  toolbar.setDense(false);
  toolbar.setUnderground(false);
  renderer.underground = false;
  selectTool('pointer');
  updateMenuChecks();
  clock.monthIndex = state.monthIndex;
  clock.accumulator = 0;
  setSpeed(clock, 1);
  hud.setSpeed(1);
  uiState.speed = 1;
  statusTool.textContent = 'Pointer';
  statusHint.textContent = loaded
    ? `Welcome back, Mayor. “${state.name}” loaded from ${source || 'save'}.`
    : `Welcome to ${state.name}, Mayor. Zone homes, shops and factories — then connect roads, power and water.`;
  recordHistory(state);
  if (!loaded) {
    autosave(localStorage, state);
    flashLed();
    title.refresh(hasSavedCity());
  }
  window.dispatchEvent(new CustomEvent('town:city-started', { detail: { state, loaded, source } }));
}

function continueLatest() {
  const latest = latestSave(localStorage);
  if (!latest) { statusHint.textContent = 'No saved city yet. Start a new one!'; return; }
  const res = loadFromSlot(localStorage, latest.slot);
  if (!res.ok) { statusHint.textContent = res.error; return; }
  startCity(res.state, { loaded: true, source: latest.slot === 'autosave' ? 'autosave' : latest.slot.replace('slot', 'slot ') });
}

function openHandbookFlow() {
  refreshUtilities();
  return openHandbook(modalLayer, { getState: () => state });
}

function openOptionsFlow() {
  return openOptionsWindow(modalLayer, { sound, getState: () => state, onChange: () => { updateMenuChecks(); renderer.render(); } });
}

function showMilestoneReward(unlocked) {
  const wrap = document.createElement('div'); wrap.className = 'info-body';
  wrap.append(Object.assign(document.createElement('h3'), { textContent: unlocked.length > 1 ? 'Civic milestones reached!' : `${unlocked[0].name} unveiled!` }));
  for (const m of unlocked) wrap.append(Object.assign(document.createElement('p'), { textContent: `${m.name} — ${m.desc}` }));
  openModal(modalLayer, { title: 'A Milestone for the Town', content: wrap, className: 'info-dialog', width: 450, footer: button('Wonderful', 'btn90 primary', () => closeModal()) });
}

function showScenarioVictory(ev) {
  const wrap = document.createElement('div'); wrap.className = 'info-body';
  wrap.append(Object.assign(document.createElement('h3'), { textContent: `${ev.name} — complete!` }));
  wrap.append(Object.assign(document.createElement('p'), { textContent: 'The goals are met and the town is thriving. You can keep building for as long as you like — the city is yours now.' }));
  for (const g of ev.goals) wrap.append(Object.assign(document.createElement('p'), { textContent: `✓ ${g.label}: ${g.fmt === 'pct' ? g.current + '%' : g.fmt === 'money' ? money$(g.current) : g.current.toLocaleString('en-US')}` }));
  openModal(modalLayer, { title: 'Scenario Victory', content: wrap, className: 'info-dialog', width: 460, footer: button('Keep Building', 'btn90 primary', () => closeModal()) });
}
function money$(n) { return `${n < 0 ? '-$' : '$'}${Math.abs(n).toLocaleString('en-US')}`; }

function openGraphsFlow() {
  return openGraphsWindow(modalLayer, { getState: () => state });
}

function openNewspaperFlow(archive = false) {
  return openNewspaperWindow(modalLayer, { getState: () => state, archive });
}

function openCityHallFlow() {
  refreshUtilities();
  return openCityHall(modalLayer, {
    getState: () => state,
    onChange: () => { refreshUtilities(); updateChrome(); renderer.render(); },
  });
}

function openOrdinanceFlow() {
  return openOrdinanceWindow(modalLayer, {
    getState: () => state,
    onChange: () => { refreshUtilities(); updateChrome(); renderer.render(); },
  });
}

function openBudgetFlow() {
  markTutorial(state, 'budget');
  return openBudgetWindow(modalLayer, {
    getState: () => state,
    onChange: () => { refreshUtilities(); updateChrome(); renderer.render(); },
  });
}

function updateMenuChecks() {
  for (const [key, value] of Object.entries({ noDisasters: !!state.flags?.noDisasters, dayNight: state.flags?.dayNight !== false, autobudget: !!state.flags?.autobudget })) {
    document.querySelectorAll(`[data-check="${key}"]`).forEach(el => el.classList.toggle('on', value));
  }
}

function toggleNoDisasters() {
  state.flags = state.flags || {};
  state.flags.noDisasters = !state.flags.noDisasters;
  updateMenuChecks();
  statusHint.textContent = state.flags.noDisasters ? 'No Disasters is ON — random hazards are disabled (manual menu strikes still work).' : 'No Disasters is OFF — hazards can strike again.';
}

function afterDisaster() {
  refreshUtilities(); updateChrome(); renderer.render();
}

function disasterFireFlow() {
  const rng = Math.random;
  const hit = igniteRandomBuilding(state, rng);
  afterDisaster();
  if (!hit) { statusHint.textContent = 'Nothing is burning yet — there are no buildings to catch fire.'; return; }
  sound.play('siren');
  statusHint.textContent = `Fire at ${hit.building.name}! Use Disasters → Dispatch Fire Crews to send the brigade.`;
}

function dispatchFlow() {
  const res = dispatchEmergency(state);
  renderer.render();
  statusHint.textContent = res.ok ? `Fire crews dispatched to ${res.fires} blaze${res.fires === 1 ? '' : 's'} — suppression boosted.` : 'No fires are burning.';
}

function runDisaster(kind) {
  const rng = Math.random;
  let res;
  if (kind === 'tornado') res = triggerTornado(state, rng, { length: 9 + Math.floor(rng() * 5) });
  else if (kind === 'earthquake') res = triggerEarthquake(state, rng, { magnitude: 6.5 });
  else if (kind === 'flood') res = triggerFlood(state, rng);
  else res = triggerMeteor(state, rng, { radius: 2 });
  afterDisaster();
  const names = { tornado: 'Tornado', earthquake: 'Earthquake', flood: 'Flood', meteor: 'Meteor strike' };
  const extra = res.destroyed != null ? ` ${res.destroyed} destroyed, ${res.damaged} damaged.` : '';
  const heads = { tornado: 'TORNADO CUTS SWATH THROUGH TOWN', earthquake: 'QUAKE SHATTERS VALLEY', flood: 'FLOODWATERS SWAMP SHORELINE', meteor: 'METEOR STRIKES CITY' };
  publishExtra(state, heads[kind], `${names[kind]} struck ${state.name} this month.${extra} Emergency crews are assessing the damage and City Hall has promised to rebuild.`, 'Disaster extra');
  statusHint.textContent = `${names[kind]}!${extra}`;
}

function openSaveFlow() {
  return openSaveWindow(modalLayer, {
    getState: () => state,
    onLoad: (next, info) => startCity(next, { loaded: true, source: info?.slot === 'import' ? 'imported JSON' : (info?.slot || 'save') }),
    onChanged: () => title.refresh(hasSavedCity()),
  });
}

function openNewCityFlow(fromTitle = false) {
  if (fromTitle) {
    titleScreenEl.hidden = true;
    titleIsOpen = false;
  }
  const defaults = {
    name: fromTitle || state.name === 'Lakeview' ? randomCityName() : state.name,
    seed: 2000,
    difficulty: state.difficulty || 'medium',
    scenarioId: 'freeplay',
  };
  openNewCityDialog(modalLayer, {
    defaults,
    onStart: (opts) => {
      const city = setupScenario(opts.scenarioId, opts);
      startCity(city);
    },
    onCancel: () => {
      if (fromTitle) showTitle();
    },
  });
}

function showTitle() {
  closeAllModals();
  titleIsOpen = true;
  title.show();
  title.refresh(hasSavedCity());
  titleScreenEl.hidden = false;
  if (tooltipEl) tooltipEl.hidden = true;
}

const title = initTitleScreen(titleScreenEl, {
  hasSave: hasSavedCity,
  onNew: () => openNewCityFlow(true),
  onContinue: () => handleAction('continue-city'),
  onHowTo: () => openHelp('howto'),
  onAbout: () => openHelp('about'),
});
title.show();
titleScreenEl.hidden = false;

function makeEl(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function openHelp(kind) {
  const wrap = makeEl('div', 'info-body');
  let titleText = 'Help';
  if (kind === 'howto') {
    titleText = "Mayor's Quick Start";
    wrap.append(makeEl('h3', '', 'The six-step founding loop'));
    const ol = makeEl('ol');
    for (const line of [
      'Zone residential (green), commercial (blue) and industrial (yellow) land. Drag a rectangle with the R, C or I tool.',
      'Lay roads with the Road tool. Every growing neighbourhood needs road access.',
      'Place a power plant, then string Power Lines from the plant to every zone.',
      'Add a Water Pump beside water, connect it with underground pipes, and flip Underground View to check your work.',
      'Open the City Desk → Budget. Set fair taxes, keep services funded and watch the RCI demand gauge.',
      'When the Town Crier arrives, read it. Disasters, advice and the occasional frog convention are all in there.',
    ]) ol.append(makeEl('li', '', line));
    wrap.append(ol);
    wrap.append(makeEl('p', 'fine', 'Tip: the game pauses whenever a dialog or city window is open. Use Space to pause, 1–3 for speed.'));
  } else if (kind === 'controls') {
    titleText = 'Controls & Shortcuts';
    wrap.append(makeEl('h3', '', 'Keyboard'));
    const keys = makeEl('div', 'keys');
    for (const [k, v] of [
      ['Arrows / WASD', 'Pan the city view'],
      ['+ / -', 'Zoom in and out'],
      ['[ / ]', 'Rotate the view 90°'],
      ['Home', 'Centre on the founding basin'],
      ['Shift + drag', 'Pan with the left mouse button'],
      ['Space / 1 2 3', 'Pause and simulation speed'],
      ['Right / middle drag', 'Pan the city view'],
      ['Wheel', 'Zoom toward the cursor'],
      ['V X Q', 'Pointer, Bulldozer, Query'],
      ['R C I', 'Residential, Commercial, Industrial zone'],
      ['O L P', 'Road, Rail, Power Plant'],
      ['H', 'Open the Mayor’s Handbook'],
    ]) { keys.append(makeEl('kbd', '', k), makeEl('span', '', v)); }
    wrap.append(keys);
  } else if (kind === 'about') {
    titleText = 'About Town Sim 2000';
    wrap.append(makeEl('h3', '', 'A love letter to the isometric age'));
    wrap.append(makeEl('p', '', 'Town Sim 2000 is an original browser city builder: 2:1 isometric pixel art, beveled 1990s chrome, a three-column tool palette, and a living town of zones, taxes, pipes and newspapers.'));
    wrap.append(makeEl('p', '', 'Every tile, building, icon and sound is generated in code. No art, code, text or audio from SimCity 2000 or any other commercial game is included.'));
    wrap.append(makeEl('p', 'fine', 'Not affiliated with or endorsed by Maxis or Electronic Arts. Research notes and sources live in docs/RESEARCH.md.'));
  }
  const modal = openModal(modalLayer, {
    title: titleText,
    content: wrap,
    footer: button('Close', 'btn90 primary', () => closeModal()),
    className: 'info-dialog',
    width: 540,
  });
  return modal;
}

// ---- Action router --------------------------------------------------------
const handlers = {
  'view-zoom-in': () => renderer.setZoom(renderer.camera.zoom * 1.15),
  'view-zoom-out': () => renderer.setZoom(renderer.camera.zoom / 1.15),
  'view-rotate-cw': () => renderer.rotate(1),
  'view-rotate-ccw': () => renderer.rotate(-1),
  'view-center': () => renderer.centerOn(state.terrain.center.x, state.terrain.center.y),
  'open-minimap': () => { const el = document.querySelector('#minimap-window'); if (minimap.isCollapsed()) minimap.setCollapsed(false); else el.hidden = !el.hidden; },
  'toggle-underground': toggleUnderground,
  'new-city': () => openNewCityFlow(false),
  'quit-title': () => showTitle(),
  'open-controls': () => openHelp('controls'),
  'open-options': () => openOptionsFlow(),
  'open-about': () => openHelp('about'),
  'open-handbook': () => openHandbookFlow(),
  'open-budget': () => openBudgetFlow(),
  'open-ordinances': () => openOrdinanceFlow(),
  'open-cityhall': () => openCityHallFlow(),
  'open-newspaper': () => openNewspaperFlow(false),
  'open-graphs': () => openGraphsFlow(),
  'open-query': () => selectTool('query'),
  'open-newspaper-archive': () => openNewspaperFlow(true),
  'open-save': () => openSaveFlow(),
  'disaster-fire': () => disasterFireFlow(),
  'dispatch-emergency': () => dispatchFlow(),
  'disaster-tornado': () => runDisaster('tornado'),
  'disaster-earthquake': () => runDisaster('earthquake'),
  'disaster-flood': () => runDisaster('flood'),
  'disaster-meteor': () => runDisaster('meteor'),
  'toggle-no-disasters': () => toggleNoDisasters(),
  'open-load': () => openSaveFlow(),
  'export-city': () => openSaveFlow(),
  'import-city': () => openSaveFlow(),
  'continue-city': () => continueLatest(),
  'undo': () => { if (undo(state)) { updateChrome(); renderer.render(); statusHint.textContent = 'Undid the last change.'; } },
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
  if (ev.key === 'F3') { ev.preventDefault(); uiState.perf = !uiState.perf; let el = document.querySelector('#perf-readout'); if (!el) { el = document.createElement('div'); el.id = 'perf-readout'; el.className = 'view-banner'; el.style.cssText = 'top:auto;bottom:38px;left:136px;transform:none;'; document.querySelector('#workspace').append(el); } el.hidden = !uiState.perf; return; }
  if (titleIsOpen || modalLayer.querySelector('.modal-backdrop')) return;
  if (ev.code === 'Space') {
    if (!ev.repeat) { ev.preventDefault(); setGameSpeed(togglePause(clock)); }
    return;
  }
  const key = ev.key.toLowerCase();
  if (key === '1' || key === '2' || key === '3') { ev.preventDefault(); setGameSpeed(Number(key)); return; }
  if (key === 'h') { handleAction('open-handbook'); return; }
  if (key === 'z') { ev.preventDefault(); if (undo(state)) { updateChrome(); renderer.render(); statusHint.textContent = 'Undid the last change.'; } else { statusHint.textContent = 'Nothing to undo.'; } return; }
  const id = shortcutMap.get(key);
  if (id) {
    ev.preventDefault();
    selectTool(id);
  }
});

// ---- Monthly heartbeat -----------------------------------------------------
let lastClockFrame = performance.now();
function clockLoop(now) {
  const dt = Math.max(0, now - lastClockFrame);
  lastClockFrame = now;
  if (!titleIsOpen && !document.hidden && !modalLayer.querySelector('.modal-backdrop, .floating-window')) {
    const ticks = advanceClock(clock, dt);
    for (let i = 0; i < ticks; i++) {
      state.monthIndex = clock.monthIndex;
      const growth = runGrowthTick(state);
      updatePopulation(state);
      refreshUtilities();
      const budget = monthlyBudget(state);
      // Disasters: spread active fires, roll new ignitions and random hazards.
      const hazardRng = createRng(`${state.seed}:hazard:${state.monthIndex}`);
      const fireSweep = spreadFires(state, { rng: hazardRng.next });
      if (!state.flags?.noDisasters) {
        rollFireIgnition(state, hazardRng.next, 0.012);
        triggerRandomHazard(state, hazardRng.next, DIFFICULTY[state.difficulty]?.disasterChance ?? 0.024);
      }
      if (state.tornadoFx) { state.tornadoFx.monthsLeft = (state.tornadoFx.monthsLeft || 0) - 1; if (state.tornadoFx.monthsLeft <= 0) state.tornadoFx = null; }
      refreshUtilities();
      updateChrome();
      recordHistory(state);
      const unlockedMilestones = checkMilestones(state);
      if (unlockedMilestones.length) showMilestoneReward(unlockedMilestones);
      if (state.scenarioId !== 'freeplay') {
        const ev = evaluateScenario(state);
        if (ev.completed && !state.flags.scenarioWon) { state.flags.scenarioWon = true; showScenarioVictory(ev); }
      }
      if (fireSweep.burned > 0) publishExtra(state, 'FIRE GUTS CITY BLOCK', `A blaze destroyed ${fireSweep.burned} building${fireSweep.burned === 1 ? '' : 's'} this month. The fire department urges residents to check smoke alarms and keep hydrants clear.`);
      if (state.monthIndex > 0 && state.monthIndex % 12 === 0) {
        publishIssue(state, { reason: 'annual' });
        statusHint.textContent = `A new edition of The Town Crier is on the stands — ${state.name}'s year in review.`;
      }
      window.dispatchEvent(new CustomEvent('town:month', { detail: { state, monthIndex: state.monthIndex, growth, budget, fireSweep } }));
      if (state.monthIndex > 0 && state.monthIndex % 6 === 0) {
        autosave(localStorage, state);
        flashLed();
        title.refresh(hasSavedCity());
      }
    }
  }
  requestAnimationFrame(clockLoop);
}
requestAnimationFrame(clockLoop);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !titleIsOpen && state) {
    autosave(localStorage, state);
    flashLed();
    title.refresh(hasSavedCity());
  }
});

renderer.start();
updateChrome();
updateMenuChecks();

// Debug handle used by screenshots, smoke tests and later prompts.
window.TownSim = {
  renderer, cameraControls, toolController, toolbar, quickbar, hud, clock, minimap, uiState, title, computePower, computeWater, refreshUtilities, runGrowthTick, updatePopulation, monthlyBudget, projectBudget, DEFAULT_VIEW_ZOOM,
  get state() { return state; },
  get terrain() { return state.terrain; },
  selectTool, handleAction, startCity, showTitle, openNewCityFlow, openHelp, setGameSpeed, continueLatest, openSaveFlow, openBudgetFlow, openOrdinanceFlow, openCityHallFlow, openHandbookFlow, setupScenario, evaluateScenario, checkMilestones, milestoneList, openNewspaperFlow, openGraphsFlow, openOptionsFlow, sound, openQueryAt, disasterFireFlow, runDisaster, dispatchFlow, toggleNoDisasters, flashLed,
  saveApi: { autosave, latestSave, loadFromSlot, saveToSlot, listSlots, deleteSlot, exportCity, importCity, hasSavedCity },
  getActiveTool: () => uiState.tool,
};
console.info('Town Sim 2000 ready');

// Swap in the polished rendered art pack (sprites/) when present; the game
// keeps its procedural drawing as the fallback when it is missing.
loadRenderAssets().then((ok) => {
  if (!ok) return;
  clearSpriteCache();
  applyRenderedTrees();
});

function isTyping(ev) {
  const tag = (ev.target?.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}
