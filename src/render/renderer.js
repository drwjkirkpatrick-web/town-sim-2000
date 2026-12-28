// Canvas renderer for the isometric city. Prompt 05 draws the terrain layer;
// later prompts add roads, zones, buildings and ambient life on top of the same
// painter-sorted frame loop.
import {
  TILE_W, TILE_H, HALF_W, HALF_H, ELEV_H,
  rotateGrid, tileToScreen, footprintGeometry, pointInTile, pickTile, screenToTile,
} from '../core/iso.js';
import { hash2d } from '../core/rng.js';
import { PALETTE } from './palette.js';
import { drawTree, getTreeSprites, drawGroundDetails, drawWaterGlints } from './sprites.js';

export class CityRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.terrain = null;
    this.camera = { x: 0, y: 0, zoom: 1, rot: 0 };
    this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.time = 0;
    this.running = false;
    this.lastFrame = 0;
    this.hover = null;
    this.treeSprites = null;
    this.bg = opts.background || '#143a6a';
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(canvas);
    }
    this.resize();
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    this._ro?.disconnect();
    this.running = false;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw; this.canvas.height = ch;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    if (this.terrain) this.clampCamera();
    this.render();
  }

  setTerrain(terrain) {
    this.terrain = terrain;
    this.treeSprites = getTreeSprites();
    this.centerOn(terrain.center.x, terrain.center.y, 1);
    this.render();
  }

  worldToScreen(wx, wy) {
    const z = this.camera.zoom;
    return {
      x: Math.round((wx - this.camera.x) * z + this.cssW / 2),
      y: Math.round((wy - this.camera.y) * z + this.cssH / 2),
    };
  }

  screenToWorld(sx, sy) {
    const z = this.camera.zoom;
    return { x: (sx - this.cssW / 2) / z + this.camera.x, y: (sy - this.cssH / 2) / z + this.camera.y };
  }

  tileScreen(x, y, elevation = 0) {
    const t = this.terrain;
    const p = tileToScreen(x, y, { size: t.size, rot: this.camera.rot, elevation });
    return this.worldToScreen(p.x, p.y);
  }

  centerOn(tileX, tileY, zoom = this.camera.zoom) {
    if (!this.terrain) return;
    const elev = this.terrain.height[Math.round(tileY) * this.terrain.size + Math.round(tileX)] || 0;
    const p = tileToScreen(tileX, tileY, { size: this.terrain.size, rot: this.camera.rot, elevation: elev });
    this.camera.zoom = zoom;
    this.camera.x = p.x; this.camera.y = p.y;
    this.clampCamera();
  }

  panByScreen(dx, dy) {
    this.camera.x -= dx / this.camera.zoom;
    this.camera.y -= dy / this.camera.zoom;
    this.clampCamera();
    this.render();
  }

  clampCamera() {
    if (!this.terrain) return;
    const s = this.terrain.size;
    // In rotated coords the map diamond spans +/- (s-1)*HALF_W on x and
    // 0..(s-1)*TILE_H on y. Leave a little breathing room past the shoreline.
    const xMax = (s - 1) * HALF_W;
    const yMax = (s - 1) * TILE_H;
    this.camera.x = Math.max(-xMax, Math.min(xMax, this.camera.x));
    this.camera.y = Math.max(-TILE_H * 2, Math.min(yMax + TILE_H * 2, this.camera.y));
  }

  // Pick the visible tile under a canvas-local CSS pixel coordinate.
  tileAtScreen(sx, sy) {
    if (!this.terrain) return null;
    const w = this.screenToWorld(sx, sy);
    const t = this.terrain;
    const elevationAt = (x, y) => t.height[y * t.size + x] || 0;
    return pickTile(w.x, w.y, { size: t.size, rot: this.camera.rot, elevationAt, radius: 6 });
  }

  // Rotate 90° while keeping the tile at the centre of the view in view.
  rotate(delta) {
    if (!this.terrain) return;
    const s = this.terrain.size;
    const approx = screenToTile(this.camera.x, this.camera.y, { size: s, rot: this.camera.rot });
    this.camera.rot = ((this.camera.rot + delta) % 4 + 4) % 4;
    const x = Math.max(0, Math.min(s - 1, approx.x));
    const y = Math.max(0, Math.min(s - 1, approx.y));
    this.centerOn(x, y, this.camera.zoom);
    this.render();
  }

  setZoom(zoom, anchorScreen = null) {
    const old = this.camera.zoom;
    const next = Math.max(0.55, Math.min(1.8, zoom));
    if (next === old) return;
    if (anchorScreen) {
      const before = this.screenToWorld(anchorScreen.x, anchorScreen.y);
      this.camera.zoom = next;
      const after = this.screenToWorld(anchorScreen.x, anchorScreen.y);
      this.camera.x += before.x - after.x;
      this.camera.y += before.y - after.y;
    } else {
      this.camera.zoom = next;
    }
    this.clampCamera();
    this.render();
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      this.time = now / 1000;
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  // ---- Frame ------------------------------------------------------------
  render() {
    const ctx = this.ctx;
    const t = this.terrain;
    if (!t) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.bg;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    if (!t) return;

    const s = t.size, rot = this.camera.rot, zoom = this.camera.zoom;
    const items = [];

    // For 64×64 this is only 4,096 tiles; prompt 45 adds strict view culling.
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const [u, v] = rotateGrid(x, y, s, rot);
        const depth = u + v;
        // Cheap screen reject around the frame.
        const elev = t.height[i];
        const p = tileToScreen(x, y, { size: s, rot, elevation: 0 });
        const sx = (p.x - this.camera.x) * zoom + this.cssW / 2;
        const sy = (p.y - this.camera.y) * zoom + this.cssH / 2;
        const margin = (TILE_W * zoom) + 80;
        if (sx < -margin || sy < -margin * 2 || sx > this.cssW + margin || sy > this.cssH + margin) continue;
        items.push({ kind: 'ground', depth, x, y, i, elev });
        if (t.tree[i] && !t.water[i]) items.push({ kind: 'tree', depth: depth + 0.35, x, y, i, elev });
      }
    }
    items.sort((a, b) => a.depth - b.depth || (a.kind === 'ground' ? -1 : 1) - (b.kind === 'ground' ? -1 : 1));

    for (const item of items) {
      if (item.kind === 'ground') this.drawGround(item);
      else if (item.kind === 'tree') this.drawTreeItem(item);
    }

    // Hover tile highlight (active from prompt 06 onward).
    if (this.hover) this.drawHover();
    this.drawFrameOverlays();
  }

  groundColors(i) {
    const t = this.terrain;
    if (t.water[i]) {
      const h = hash2d(itemX(i, t.size), itemY(i, t.size), t.seed + 701);
      return PALETTE.water[Math.floor(h * PALETTE.water.length)];
    }
    if (t.beach[i]) {
      const h = hash2d(Math.floor(i / 3), i % 5, t.seed + 703);
      return PALETTE.beach[Math.floor(h * PALETTE.beach.length)];
    }
    const h = hash2d(Math.floor(i / 7), i % 11, t.seed + 709);
    return PALETTE.grass[Math.floor(h * PALETTE.grass.length)];
  }

  diamondPath(ctx, cx, cy, halfW, halfH) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH);
    ctx.lineTo(cx + halfW, cy);
    ctx.lineTo(cx, cy + halfH);
    ctx.lineTo(cx - halfW, cy);
    ctx.closePath();
  }

  drawGround(item) {
    const ctx = this.ctx;
    const t = this.terrain;
    const { x, y, i, elev } = item;
    const zoom = this.camera.zoom;
    const hw = HALF_W * zoom, hh = HALF_H * zoom, eh = elev * ELEV_H * zoom;
    const p = tileToScreen(x, y, { size: t.size, rot: this.camera.rot, elevation: elev });
    const c = this.worldToScreen(p.x, p.y);
    const cx = c.x, cy = c.y;

    // Cliff faces first (they sit under the top face).
    if (elev > 0) {
      const rim = this.worldToScreen(p.x, p.y + eh); // base-level centre
      const bx = rim.x, by = rim.y;
      // Left face
      ctx.fillStyle = PALETTE.cliffLeft;
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(bx, by + hh);
      ctx.lineTo(bx - hw, by);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.cliffLeft; ctx.lineWidth = 1; ctx.stroke();
      // Right face
      ctx.fillStyle = PALETTE.cliffRight;
      ctx.beginPath();
      ctx.moveTo(cx, cy + hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(bx + hw, by);
      ctx.lineTo(bx, by + hh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.cliffRight; ctx.lineWidth = 1; ctx.stroke();
      // Strata lines every 4 logical pixels of height.
      const hpx = Math.round(eh);
      for (let sy = 3; sy < hpx; sy += 4) {
        ctx.fillStyle = PALETTE.cliffStrataLeft;
        ctx.fillRect(Math.round(cx - hw + sy * 1.7), Math.round(cy + sy), Math.round(hw - sy * 0.7), 1);
        ctx.fillStyle = PALETTE.cliffStrataRight;
        ctx.fillRect(Math.round(cx + sy * 0.15), Math.round(cy + hh + sy - 2), Math.round(hw - sy * 1.2), 1);
      }
      // Rim highlight along the top-left edge
      ctx.strokeStyle = PALETTE.cliffRim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - hw + 0.5, cy);
      ctx.lineTo(cx, cy - hh + 0.5);
      ctx.stroke();
    }

    // Top face
    const color = this.groundColors(i);
    this.diamondPath(ctx, cx, cy, hw, hh);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (t.water[i]) {
      this.drawWater(cx, cy, x, y, i, hw, hh);
    } else if (t.beach[i]) {
      drawGroundDetails(ctx, cx, cy, x, y, t.seed, 'beach', zoom, this.time);
    } else {
      drawGroundDetails(ctx, cx, cy, x, y, t.seed, 'grass', zoom, this.time);
      // Subtle elevation shading on the top face: raised ground stays legible.
      if (elev >= 5) {
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = '#fff6c8';
        this.diamondPath(ctx, cx, cy, hw, hh);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  drawWater(cx, cy, x, y, i, hw, hh) {
    const ctx = this.ctx;
    const t = this.terrain, zoom = this.camera.zoom;
    // Two-tone chevrons give the water a hand-dithered feel.
    ctx.save();
    this.diamondPath(ctx, cx, cy, hw, hh);
    ctx.clip();
    const phase = ((x * 7 + y * 13 + this.time * 5) % 24 + 24) % 24;
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.globalAlpha = 0.34;
    for (let row = -1; row < 4; row++) {
      const yy = Math.round(cy - hh + row * 10 * zoom + ((phase * zoom) % (10 * zoom)));
      const off = (row % 2 ? 8 : 0) * zoom;
      for (let k = 0; k < 4; k++) {
        const xx = cx - hw + off + k * 18 * zoom;
        ctx.fillRect(Math.round(xx), yy, Math.round(8 * zoom), Math.max(1, Math.round(zoom)));
        ctx.fillRect(Math.round(xx + 3 * zoom), yy + Math.round(2 * zoom), Math.round(4 * zoom), Math.max(1, Math.round(zoom)));
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    drawWaterGlints(ctx, cx, cy, x, y, t.seed, zoom, this.time);
  }

  drawTreeItem(item) {
    const ctx = this.ctx;
    const t = this.terrain, zoom = this.camera.zoom;
    const p = tileToScreen(item.x, item.y, { size: t.size, rot: this.camera.rot, elevation: item.elev });
    const c = this.worldToScreen(p.x, p.y);
    const h = hash2d(item.x * 3 + 1, item.y * 5 - 2, t.seed + 177);
    const variant = Math.floor(h * 4);
    // Keep trees inside the diamond a little, and let them overlap nicely.
    const ox = (hash2d(item.x, item.y, t.seed + 181) - 0.5) * 16 * zoom;
    const oy = (hash2d(item.x, item.y, t.seed + 191) - 0.5) * 6 * zoom;
    drawTree(ctx, c.x + ox, c.y + oy + 6 * zoom, variant, zoom);
  }

  // Gold hover diamond + hard black/white outline, drawn above the world so
  // the selected tile stays readable over trees and later over buildings.
  drawHover() {
    const ctx = this.ctx;
    const t = this.terrain, h = this.hover;
    if (!t || !h) return;
    const x = Math.floor(h.x), y = Math.floor(h.y);
    if (x < 0 || y < 0 || x >= t.size || y >= t.size) return;
    const elev = t.height[y * t.size + x] || 0;
    const g = footprintGeometry(x, y, h.w || 1, h.h || 1, { size: t.size, rot: this.camera.rot, elevation: elev });
    const pts = g.polygon.map(p => this.worldToScreen(p.x, p.y));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = h.valid === false ? 'rgba(255,80,60,0.28)' : 'rgba(255,238,150,0.30)';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#1b1b1b'; ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = h.valid === false ? '#ffb0a6' : '#fff7c2'; ctx.stroke();
  }

  drawFrameOverlays() {
    // Prompt 37 adds day/night tint; prompt 42 adds optional scanlines.
  }
}

function itemX(i, size) { return i % size; }
function itemY(i, size) { return Math.floor(i / size); }
