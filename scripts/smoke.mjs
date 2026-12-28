#!/usr/bin/env node
// Browser QA smoke: title → new city → zone → road → power → water → growth →
// budget → newspaper → save → load, plus a mobile layout check. Writes docs/QA.json.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.TOWN_URL || 'http://127.0.0.1:4180/';
const OUT = path.join(ROOT, 'docs', 'qa');
const QA_PATH = path.join(ROOT, 'docs', 'QA.json');
const EXE = process.env.CHROMIUM_PATH || ['/home/walker/.cache/ms-playwright/chromium-1234/chrome-linux/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));

const results = [];
const errors = [];
const started = Date.now();
function record(name, ok, detail = '') { results.push({ step: name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) errors.push(`${name}: ${detail}`); }
async function step(page, name, fn) {
  const t0 = Date.now();
  try { const detail = await fn(); record(name, true, `${detail || 'ok'} (${Date.now() - t0}ms)`); }
  catch (e) { record(name, false, String(e.message || e).split('\n')[0]); }
}

async function serverUp() {
  try { const r = await fetch(URL); return r.ok; } catch { return false; }
}
let child = null;
if (!(await serverUp())) {
  child = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await serverUp()); i++) await new Promise(r => setTimeout(r, 100));
}
if (!(await serverUp())) { console.error('No dev server at ' + URL); process.exit(1); }

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: EXE, args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));
page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

await step(page, 'title loads', async () => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(OUT, 'smoke-title.png') });
  return await page.title();
});

await step(page, 'new city flow', async () => {
  await page.locator('[data-title-action="new"]').click();
  await page.locator('#nc-name').fill('Smokeville');
  await page.locator('#nc-scenario').selectOption('freeplay');
  await page.locator('.modal-footer .primary').click();
  await page.waitForFunction(() => window.TownSim?.state?.name === 'Smokeville');
  return `seed ${await page.evaluate(() => window.TownSim.state.seed)}`;
});

let site = null;
await step(page, 'find dry build site', async () => {
  site = await page.evaluate(async () => {
    const s = window.TownSim.state, r = window.TownSim.renderer;
    const c = s.terrain.center;
    let spot = null;
    for (let rad = 0; rad < 22 && !spot; rad++) for (let y = c.y - 9 - rad; y <= c.y + 4 + rad && !spot; y++) for (let x = c.x - 12 - rad; x <= c.x + 4 + rad; x++) {
      let ok = true;
      for (let yy = y; yy < y + 8 && ok; yy++) for (let xx = x; xx < x + 12; xx++) { const i = yy * s.size + xx; if (s.terrain.water[i] || s.terrain.beach[i]) { ok = false; break; } }
      if (ok) { spot = { x, y }; break; }
    }
    s.money = 50000; s.flags.noDisasters = true;
    r.centerOn(spot.x + 5, spot.y + 4, 1.35); r.render();
    return spot;
  });
  await page.evaluate((s) => { window.__smokeSite = s; }, site);
  return `site (${site.x}, ${site.y})`;
});

async function tilePoint(x, y) {
  return page.evaluate(({ x, y }) => {
    const r = window.TownSim.renderer, s = window.TownSim.state;
    const i = Math.round(y) * s.size + Math.round(x);
    const e = s.terrain.height[i] || 0;
    const p = r.tileScreen(x, y, e);
    const b = document.querySelector('#city-canvas').getBoundingClientRect();
    return { x: b.left + p.x, y: b.top + p.y };
  }, { x, y });
}
async function dragTiles(tool, x1, y1, x2, y2) {
  await page.locator(`.tool-window [data-tool="${tool}"]`).click();
  const a = await tilePoint(x1, y1), b = await tilePoint(x2, y2);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(80);
}

await step(page, 'zone residential + commercial', async () => {
  await dragTiles('zone-r', site.x, site.y + 1, site.x + 2, site.y + 1);
  await dragTiles('zone-c', site.x + 3, site.y + 1, site.x + 4, site.y + 1);
  const z = await page.evaluate(() => window.TownSim.state.tiles.filter(t => t.zone).length);
  if (z < 5) throw new Error(`zoned ${z} tiles`);
  return `${z} zoned tiles`;
});

await step(page, 'lay roads', async () => {
  await dragTiles('road', site.x - 1, site.y + 2, site.x + 7, site.y + 2);
  const n = await page.evaluate(() => window.TownSim.state.tiles.filter(t => t.road).length);
  if (n < 8) throw new Error(`roads ${n}`);
  return `${n} road tiles`;
});

await step(page, 'power plant + pylons', async () => {
  const r = await page.evaluate(async ({ x, y }) => {
    const A = await import('/src/core/actions.js');
    const C = await import('/src/core/catalog.js');
    const s = window.TownSim.state;
    const coal = C.PLANT_BY_ID.coal;
    const pr = A.placeBuilding(s, { ...coal, kind: 'plant', type: 'plant', source: coal.id, zone: null }, x + 8, y);
    let wires = 0;
    for (let xx = x; xx <= x + 7; xx++) { if (A.placeWire(s, xx, y).ok) wires++; }
    window.TownSim.refreshUtilities(); window.TownSim.renderer.render();
    return { placed: pr.ok, wires, cap: s.stats.powerCapacity || s._power?.capacity || 0, pct: s._power?.pct ?? 0 };
  }, site);
  if (!r.placed || !(r.cap > 0)) throw new Error(JSON.stringify(r));
  return `coal online, ${r.cap} MW`;
});

await step(page, 'water pump + pipes', async () => {
  const r = await page.evaluate(async ({ x, y }) => {
    const A = await import('/src/core/actions.js');
    const C = await import('/src/core/catalog.js');
    const s = window.TownSim.state;
    // find a shoreline land tile near the city center
    let shore = null;
    for (let yy = 2; yy < s.size - 2 && !shore; yy++) for (let xx = 2; xx < s.size - 2; xx++) {
      const i = yy * s.size + xx;
      if (s.terrain.water[i] || s.terrain.beach[i]) continue;
      const adj = [i - 1, i + 1, i - s.size, i + s.size].some(j => s.terrain.water[j]);
      if (!adj) continue;
      const t = s.tiles[i]; if (t.road || t.building != null || t.zone) continue;
      shore = { x: xx, y: yy }; break;
    }
    if (!shore) return { ok: false, why: 'no shore' };
    s.money = Math.max(s.money, 30000);
    const p1 = A.placeBuilding(s, { ...C.PUMP }, shore.x, shore.y);
    // water tower on a nearby buildable tile and a short pipe stub
    let tower = null;
    for (let r = 1; r < 6 && !tower; r++) for (let dy = -r; dy <= r && !tower; dy++) for (let dx = -r; dx <= r; dx++) {
      const tx = shore.x + dx, ty = shore.y + dy; if (tx < 1 || ty < 1 || tx >= s.size - 1 || ty >= s.size - 1) continue;
      const t = s.tiles[ty * s.size + tx]; const i = ty * s.size + tx;
      if (s.terrain.water[i] || s.terrain.beach[i] || t.road || t.building != null || t.zone) continue;
      const tr = A.placeBuilding(s, { ...C.WATER_TOWER }, tx, ty);
      if (tr.ok) { tower = { x: tx, y: ty }; break; }
    }
    let pipes = 0;
    if (tower) { const dx = Math.sign(shore.x - tower.x), dy = Math.sign(shore.y - tower.y); let px = tower.x, py = tower.y; for (let k = 0; k < 8 && (px !== shore.x || py !== shore.y); k++) { if (px !== shore.x) px += dx; else if (py !== shore.y) py += dy; const res = A.placePipe(s, px, py); if (res?.ok !== false) pipes++; } }
    window.TownSim.refreshUtilities(); window.TownSim.renderer.render();
    return { ok: p1.ok, shore, tower, pipes };
  }, site);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return `pump at (${r.shore.x},${r.shore.y}), tower ${r.tower ? 'yes' : 'no'}, ${r.pipes} pipe tiles`;
});

await step(page, 'simulate growth + revenue', async () => {
  const r = await page.evaluate(async () => {
    const G = await import('/src/core/growth.js');
    const P = await import('/src/core/population.js');
    const B = await import('/src/core/budget.js');
    const s = window.TownSim.state;
    let revenue = 0;
    for (let m = 0; m < 24; m++) {
      G.runGrowthTick(s); P.updatePopulation(s); window.TownSim.refreshUtilities(s);
      const bud = B.monthlyBudget(s); revenue += bud.revenue?.total || 0; s.monthIndex++;
    }
    window.TownSim.refreshUtilities(); window.TownSim.refreshUtilities();
    window.TownSim.renderer.centerOn(window.__smokeSite.x + 4, window.__smokeSite.y + 2, 1.55);
    window.TownSim.renderer.render();
    return { buildings: s.buildings.length, pop: s.stats.population, revenue: Math.round(revenue), month: s.monthIndex };
  });
  await page.screenshot({ path: path.join(OUT, 'smoke-city.png') });
  if (r.buildings < 2) throw new Error(JSON.stringify(r));
  return `24 months, ${r.buildings} buildings, pop ${r.pop}, revenue $${r.revenue}`;
});

await step(page, 'budget window', async () => {
  await page.locator('#quickbar [data-action="open-budget"]').click();
  await page.waitForSelector('.floating-window[data-window-title^="Budget"]');
  await page.screenshot({ path: path.join(OUT, 'smoke-budget.png') });
  const rows = await page.locator('.floating-window[data-window-title^="Budget"] .ledger-row, .floating-window[data-window-title^="Budget"] tr').count();
  await page.keyboard.press('Escape');
  return `${rows} ledger rows`;
});

await step(page, 'newspaper window', async () => {
  await page.locator('#quickbar [data-action="open-newspaper"]').click();
  await page.waitForSelector('.newspaper');
  const headline = await page.locator('.paper-headline').textContent();
  await page.screenshot({ path: path.join(OUT, 'smoke-newspaper.png') });
  await page.keyboard.press('Escape');
  return headline || 'issue opened';
});

await step(page, 'save then load', async () => {
  const before = await page.evaluate(() => window.TownSim.state.money);
  await page.locator('#quickbar [data-action="open-save"]').click();
  await page.waitForSelector('.floating-window[data-window-title="Save / Load City"]');
  await page.locator('.save-row[data-slot="slot1"] button', { hasText: 'Save' }).click();
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('townsim.save.')).length);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.TownSim.state.money = 123456; window.TownSim.refreshUtilities(); });
  await page.locator('#quickbar [data-action="open-save"]').click();
  await page.waitForSelector('.floating-window[data-window-title="Save / Load City"]');
  await page.locator('.save-row[data-slot="slot1"] button', { hasText: 'Load' }).click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => window.TownSim.state.money);
  await page.screenshot({ path: path.join(OUT, 'smoke-loaded.png') });
  if (after !== before) throw new Error(`money before ${before} after ${after}`);
  return `save key present (${saved}), restored $${after}`;
});

await step(page, 'mobile 390x844 layout', async () => {
  const mob = await context.newPage();
  await mob.setViewportSize({ width: 390, height: 844 });
  await mob.goto(URL, { waitUntil: 'networkidle' });
  await mob.screenshot({ path: path.join(OUT, 'smoke-mobile.png') });
  const m = await mob.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth }));
  await mob.close();
  if (m.overflow) throw new Error(JSON.stringify(m));
  return `scrollWidth ${m.sw} = viewport ${m.iw}`;
});

await step(page, 'zero browser errors', async () => {
  if (pageErrors.length) throw new Error(pageErrors.slice(0, 3).join(' | '));
  return `${pageErrors.length} page errors`;
});

const report = {
  generatedAt: new Date().toISOString(), url: URL, viewport: '1280x800 + 390x844',
  durationMs: Date.now() - started, passed: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length,
  pageErrors, results, screenshots: fs.readdirSync(OUT).filter(f => f.startsWith('smoke-')).sort(),
};
fs.writeFileSync(QA_PATH, JSON.stringify(report, null, 2) + '\n');
await browser.close();
if (child) child.kill();
console.log(`\nQA ${report.failed === 0 ? 'PASS' : 'FAIL'} — ${report.passed}/${results.length} steps, ${pageErrors.length} page errors, ${report.durationMs}ms`);
process.exit(report.failed === 0 ? 0 : 1);
