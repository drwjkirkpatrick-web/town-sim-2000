// Canvas renderer for the isometric city. Prompt 05 draws the terrain layer;
// later prompts add roads, zones, buildings and ambient life on top of the same
// painter-sorted frame loop.
import {
  TILE_W, TILE_H, HALF_W, HALF_H, ELEV_H, TILE_SCALE,
  rotateGrid, tileToScreen, footprintGeometry, pointInTile, pickTile, screenToTile,
} from '../core/iso.js';
import { hash2d } from '../core/rng.js';
import { PALETTE } from './palette.js';
import { roadMask, railMask, wireMask, pipeMask } from '../core/networks.js';
import { getBuildingSprite } from './buildingSprites.js';
import { ambientCars, birdFlock, dayNightFactor, fractionalTileToScreen } from './ambient.js';
import { drawTree, getTreeSprites, drawGroundDetails, drawWaterGlints } from './sprites.js';
import { getRenderAsset } from './renderAssets.js';
import { TREE_VARIETIES } from '../core/variety.js';

export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 2.0;
const DETAIL_K = TILE_SCALE; // 1.5: detail drawn at the original 64px basis

export class CityRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.terrain = null;
    this.state = null;
    this.preview = null;
    this.overlay = null;
    this.reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.perf = { frames: 0, avgMs: 0, lastMs: 0, items: 0 };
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
    this.state = null;
    this.terrain = terrain;
    this.treeSprites = getTreeSprites();
    this.centerOn(terrain.center.x, terrain.center.y, 1);
    this.render();
  }

  // Bind the renderer to the full city state (terrain + tile layers + buildings).
  setState(state) {
    this.state = state;
    this.terrain = state.terrain;
    this.treeSprites = getTreeSprites();
    this.clampCamera();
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
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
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
    const perfStart = typeof performance !== 'undefined' ? performance.now() : 0;
    const ctx = this.ctx;
    const t = this.terrain;
    if (!t) return;
    const st = this.state;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.bg;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    const s = t.size, rot = this.camera.rot, zoom = this.camera.zoom;
    const items = [];
    const margin = (TILE_W * zoom) + 90;

    // For 64x64 this is only 4,096 tiles; prompt 45 adds strict view culling.
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        const [u, v] = rotateGrid(x, y, s, rot);
        const depth = u + v;
        const elev = t.height[i];
        const p = tileToScreen(x, y, { size: s, rot, elevation: 0 });
        const sx = (p.x - this.camera.x) * zoom + this.cssW / 2;
        const sy = (p.y - this.camera.y) * zoom + this.cssH / 2;
        if (sx < -margin || sy < -margin * 2 || sx > this.cssW + margin || sy > this.cssH + margin) continue;
        items.push({ kind: 'ground', depth, x, y, i, elev });
        const tile = st ? st.tiles[i] : null;
        if (tile?.wire && !this.underground) items.push({ kind: 'wire', depth: depth + 0.28, x, y, i, elev });
        if (tile?.landmark) items.push({ kind: 'landmark', depth: depth + 0.40, x, y, i, elev });
        const blocked = tile && (tile.road || tile.rail || tile.building != null || tile.wire || tile.landmark);
        if (t.tree[i] && !t.water[i] && !blocked && !this.underground) items.push({ kind: 'tree', depth: depth + 0.35, x, y, i, elev });
      }
    }
    if (st) {
      for (const b of st.buildings) {
        const cells = [
          rotateGrid(b.x, b.y, s, rot), rotateGrid(b.x + b.w - 1, b.y, s, rot),
          rotateGrid(b.x, b.y + b.h - 1, s, rot), rotateGrid(b.x + b.w - 1, b.y + b.h - 1, s, rot),
        ];
        let maxSum = -1;
        for (const [u, v] of cells) maxSum = Math.max(maxSum, u + v);
        items.push({ kind: 'building', depth: maxSum + 0.45, building: b });
      }
    }
    const rank = { ground: 0, wire: 1, tree: 2, landmark: 2, building: 3 };
    items.sort((a, b) => (a.depth - b.depth) || (rank[a.kind] - rank[b.kind]));
    for (const item of items) {
      if (item.kind === 'ground') this.drawGround(item);
      else if (item.kind === 'wire') this.drawWireItem(item);
      else if (item.kind === 'tree') this.drawTreeItem(item);
      else if (item.kind === 'building') this.drawBuildingItem(item);
      else if (item.kind === 'landmark') this.drawLandmarkItem(item);
    }
    if (!this.underground) this.drawAmbient();
    this.drawDisasterFx();
    this.drawPowerWarnings();
    this.perf.items = items.length;
    if (this.preview) this.drawPreview();
    if (this.hover) this.drawHover();
    this.drawFrameOverlays();
    if (perfStart) { const dt = performance.now() - perfStart; this.perf.lastMs = dt; this.perf.avgMs = this.perf.avgMs ? this.perf.avgMs * 0.9 + dt * 0.1 : dt; this.perf.frames++; }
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

    // Top face — a polished rendered tile (sprites/tile-*.png) when the art
    // pack loaded, otherwise the procedural fill and speckles.
    const groundKind = t.water[i] ? 'water' : (t.beach[i] ? 'beach' : 'grass');
    const tileArt = getRenderAsset('tiles', 'tile-' + groundKind);
    if (tileArt) {
      // Procedural base first so antialiased clip edges blend into ground, not sky.
      const color = this.groundColors(i);
      this.diamondPath(ctx, cx, cy, hw, hh);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
      // Deterministic mirroring per tile breaks up the repeat of the single stamp.
      const bits = Math.floor(hash2d(x * 3 + 1, y * 5 + 2, t.seed + 733) * 4);
      const sx = (bits & 1) ? -1 : 1;
      const sy = (bits & 2) ? -1 : 1;
      ctx.save();
      this.diamondPath(ctx, cx, cy, hw, hh);
      ctx.clip();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.drawImage(tileArt.img, Math.round(-tileArt.ax * zoom), Math.round(-tileArt.ay * zoom),
        Math.round(tileArt.w * zoom), Math.round(tileArt.h * zoom));
      ctx.restore();
      if (t.water[i]) drawWaterGlints(ctx, cx, cy, x, y, t.seed, zoom, this.time);
      // Subtle elevation shading on the top face: raised ground stays legible.
      if (!t.water[i] && elev >= 5) {
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = '#fff6c8';
        this.diamondPath(ctx, cx, cy, hw, hh);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else {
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
    if (this.underground) {
      ctx.fillStyle = 'rgba(6,18,40,0.62)';
      this.diamondPath(ctx, cx, cy, hw, hh);
      ctx.fill();
    }
    this.drawTileOverlays(x, y, cx, cy, hw, hh, zoom);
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
    const variant = Math.floor(h * TREE_VARIETIES) % TREE_VARIETIES;
    const k = DETAIL_K * zoom;
    // Keep trees inside the diamond a little, and let them overlap nicely.
    const ox = (hash2d(item.x, item.y, t.seed + 181) - 0.5) * 16 * k;
    const oy = (hash2d(item.x, item.y, t.seed + 191) - 0.5) * 6 * k;
    drawTree(ctx, c.x + ox, c.y + oy + 6 * k, variant, zoom);
  }

  // ---- Tile overlays ------------------------------------------------------
  drawTileOverlays(x, y, cx, cy, hw, hh, zoom) {
    const st = this.state;
    if (!st) return;
    const tile = st.tiles[y * st.size + x];
    if (!tile) return;
    if (this.overlay && !this.underground) this.drawDataOverlay(tile, x, y, cx, cy, hw, hh, zoom);
    if (!this.underground) {
      if (tile.zone && tile.building == null) this.drawZoneOverlay(tile, x, y, cx, cy, hw, hh, zoom);
      if (tile.road) this.drawRoad(tile, x, y, cx, cy, hw, hh, zoom);
      if (tile.rail) this.drawRail(tile, x, y, cx, cy, hw, hh, zoom);
    } else if (tile.pipe) {
      this.drawPipe(tile, x, y, cx, cy, hw, hh, zoom);
    }
  }

  drawDataOverlay(tile, x, y, cx, cy, hw, hh, zoom) {
    const st = this.state, ctx = this.ctx;
    if (!st || !st._fields) return;
    const i = y * st.size + x;
    if (st.terrain.water[i]) return;
    const F = st._fields;
    let color = null;
    switch (this.overlay) {
      case 'landValue': {
        const v = F.landValue[i];
        color = v >= 65 ? `rgba(50,170,80,${0.28 + (v - 65) / 130})` : v >= 45 ? `rgba(235,200,60,${0.28 + (v - 40) / 160})` : `rgba(215,70,50,${0.30 + (45 - v) / 140})`;
        break;
      }
      case 'pollution': {
        const v = F.pollution[i]; if (v > 2) color = `rgba(120,64,40,${Math.min(0.68, 0.12 + v / 100)})`;
        break;
      }
      case 'crime': {
        const v = F.crime[i]; if (v > 4) color = `rgba(190,30,30,${Math.min(0.68, 0.10 + v / 85)})`;
        break;
      }
      case 'fire': {
        const v = F.fire[i]; if (v > 0) color = `rgba(60,140,235,${Math.min(0.60, 0.12 + v / 140)})`;
        break;
      }
      case 'power': {
        if (!(tile.zone || tile.building != null || tile.road || tile.wire)) return;
        const p = st._power; if (!p) return;
        color = p.tileGrid[i] && !p.shortage ? 'rgba(60,190,90,0.34)' : 'rgba(220,60,45,0.42)';
        break;
      }
      case 'water': {
        if (!(tile.zone || tile.building != null || tile.pipe)) return;
        const w = st._water; if (!w) return;
        color = w.tileGrid[i] && !w.shortage ? 'rgba(60,150,235,0.36)' : 'rgba(220,140,45,0.38)';
        break;
      }
      default: return;
    }
    if (!color) return;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  }

  drawRoad(tile, x, y, cx, cy, hw, hh, zoom) {
    const ctx = this.ctx;
    const mask = roadMask(this.state, x, y);
    const T = { x: cx, y: cy - hh }, R = { x: cx + hw, y: cy }, B = { x: cx, y: cy + hh }, L = { x: cx - hw, y: cy };
    const k = 0.76;
    const Ti = { x: cx, y: cy - hh * k }, Ri = { x: cx + hw * k, y: cy }, Bi = { x: cx, y: cy + hh * k }, Li = { x: cx - hw * k, y: cy };
    const poly = (pts, fill, stroke = null, lw = 1) => {
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'miter'; ctx.stroke(); }
    };
    // Sidewalk slab + dark curb
    poly([T, R, B, L], PALETTE.sidewalk, '#4d4d49', 1);
    // Asphalt core
    const tone = hash2d(x * 3, y * 5, this.terrain.seed + 811) > 0.5 ? PALETTE.road : '#626561';
    poly([Ti, Ri, Bi, Li], tone, tone, 1);
    // Arms toward connected neighbours (seamless ribbons)
    if (mask & 1) poly([T, R, Ri, Ti], tone, tone, 1);
    if (mask & 2) poly([R, B, Bi, Ri], tone, tone, 1);
    if (mask & 4) poly([B, L, Li, Bi], tone, tone, 1);
    if (mask & 8) poly([L, T, Ti, Li], tone, tone, 1);

    // Subtle wear / tar patch
    ctx.fillStyle = PALETTE.roadDark;
    ctx.globalAlpha = 0.35;
    const w1 = hash2d(x + 7, y - 3, this.terrain.seed + 821);
    ctx.fillRect(Math.round(cx - hw * 0.35 + w1 * hw * 0.4), Math.round(cy - 1), Math.round(hw * 0.25), Math.max(1, Math.round(zoom)));
    ctx.globalAlpha = 1;

    // Yellow centre dashes toward each connected edge
    ctx.strokeStyle = PALETTE.roadLine;
    ctx.lineWidth = Math.max(1.5, Math.round(2 * zoom * DETAIL_K));
    ctx.lineCap = 'butt';
    const dash = (dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 0.28, cy + dy * 0.28);
      ctx.lineTo(cx + dx * 0.62, cy + dy * 0.62);
      ctx.stroke();
    };
    if (mask & 1) dash(hw / 2, -hh / 2);
    if (mask & 2) dash(hw / 2, hh / 2);
    if (mask & 4) dash(-hw / 2, hh / 2);
    if (mask & 8) dash(-hw / 2, -hh / 2);
    if (!mask) {
      ctx.fillStyle = PALETTE.roadLine;
      const s = Math.max(2, Math.round(3 * zoom * DETAIL_K));
      ctx.fillRect(Math.round(cx - s / 2), Math.round(cy - s / 2), s, s);
    }

    // Bridge truss: bold red rails and posts over the deck
    if (tile.bridge) {
      ctx.strokeStyle = '#8e1f18'; ctx.lineWidth = Math.max(2, 3 * zoom);
      ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(B.x, B.y); ctx.lineTo(R.x, R.y); ctx.stroke();
      ctx.strokeStyle = '#d94835'; ctx.lineWidth = Math.max(1, 1.4 * zoom);
      ctx.beginPath(); ctx.moveTo(L.x, L.y - 1); ctx.lineTo(B.x, B.y - 1); ctx.lineTo(R.x, R.y - 1); ctx.stroke();
      ctx.fillStyle = '#f08a70';
      for (const p of [L, B, R]) ctx.fillRect(Math.round(p.x - 2 * zoom), Math.round(p.y - 8 * zoom), Math.max(2, 3 * zoom), Math.max(4, 8 * zoom));
      ctx.fillStyle = '#8e1f18';
      for (const p of [L, B, R]) ctx.fillRect(Math.round(p.x - 2 * zoom), Math.round(p.y - 10 * zoom), Math.max(2, 3 * zoom), Math.max(2, 2 * zoom));
    }
  }

  drawZoneOverlay(tile, x, y, cx, cy, hw, hh, zoom) {
    const ctx = this.ctx;
    const colors = {
      1: { fill: 'rgba(58,155,72,0.42)', edge: '#1f6b33', dot: 'rgba(210,255,200,0.34)', letter: 'R' },
      2: { fill: 'rgba(63,111,212,0.42)', edge: '#1e4297', dot: 'rgba(205,226,255,0.36)', letter: 'C' },
      3: { fill: 'rgba(213,165,46,0.46)', edge: '#8a630c', dot: 'rgba(255,242,190,0.40)', letter: 'I' },
    }[tile.zone];
    if (!colors) return;
    const T = { x: cx, y: cy - hh }, R = { x: cx + hw, y: cy }, B = { x: cx, y: cy + hh }, L = { x: cx - hw, y: cy };
    ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(R.x, R.y); ctx.lineTo(B.x, B.y); ctx.lineTo(L.x, L.y); ctx.closePath();
    ctx.fillStyle = colors.fill; ctx.fill();
    // Dotted half-tone so the grass texture still reads through the zone.
    ctx.fillStyle = colors.dot;
    const seed = this.terrain.seed + 907;
    const rows = 5;
    for (let r = -2; r <= 2; r++) {
      const yy = cy + r * hh * 0.30;
      for (let k = -2; k <= 2; k++) {
        if ((r + k) % 2) continue;
        const t0 = ((r + 2) / 4) * 0 + 0; // keep placement deterministic
        const xx = cx + k * hw * 0.28 + r * hw * 0.10;
        const inside = Math.abs(xx - cx) / hw + Math.abs(yy - cy) / hh < 0.80;
        if (inside && hash2d(x * 7 + k, y * 11 + r, seed) > 0.22) {
          ctx.fillRect(Math.round(xx), Math.round(yy), Math.max(2, Math.round(2 * zoom * DETAIL_K)), Math.max(2, Math.round(2 * zoom * DETAIL_K)));
        }
      }
    }
    // Crisp inner border
    const k = 0.86;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh * k); ctx.lineTo(cx + hw * k, cy); ctx.lineTo(cx, cy + hh * k); ctx.lineTo(cx - hw * k, cy); ctx.closePath();
    ctx.strokeStyle = colors.edge; ctx.lineWidth = Math.max(1, 1.3 * zoom * DETAIL_K); ctx.stroke();
    // Letter glyph (also the colour-blind cue)
    const fs = Math.max(9, Math.round(12 * zoom * DETAIL_K));
    ctx.font = `900 ${fs}px "Lucida Console", "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10,16,10,0.72)';
    ctx.fillText(colors.letter, cx + 1, cy + 1);
    ctx.fillStyle = '#fffbe8';
    ctx.fillText(colors.letter, cx, cy);
    if (tile.dense) {
      // Stacked bars in the lower-right corner signal dense zoning.
      const dz = zoom * DETAIL_K;
      const baseX = cx + hw * 0.34, baseY = cy + hh * 0.30;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#191919';
        ctx.fillRect(Math.round(baseX - 6 * dz), Math.round(baseY + i * 4 * dz - 1), Math.round(12 * dz), Math.max(2, Math.round(2 * dz)));
        ctx.fillStyle = i === 0 ? '#f7e6a8' : '#fffbe8';
        ctx.fillRect(Math.round(baseX - 5 * dz), Math.round(baseY + i * 4 * dz), Math.round(10 * dz), Math.max(1, Math.round(1 * dz)));
      }
    }
  }
  drawRail(tile, x, y, cx, cy, hw, hh, zoom) {
    const ctx = this.ctx;
    const mask = railMask(this.state, x, y);
    const dirs = [[1, hw / 2, -hh / 2], [2, hw / 2, hh / 2], [4, -hw / 2, hh / 2], [8, -hw / 2, -hh / 2]];
    const drawTrack = (dx, dy) => {
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const px = -uy, py = ux;
      const half = Math.max(4, 7 * zoom * DETAIL_K);
      const quad = (w) => [ptLocal(cx + px * w, cy + py * w), ptLocal(cx + dx + px * w, cy + dy + py * w), ptLocal(cx + dx - px * w, cy + dy - py * w), ptLocal(cx - px * w, cy - py * w)];
      const fillPoly = (pts, fill) => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
      fillPoly(quad(half), '#7a6957');
      ctx.strokeStyle = '#3f3328'; ctx.lineWidth = 1;
      const q = quad(half); ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); ctx.lineTo(q[1].x, q[1].y); ctx.moveTo(q[2].x, q[2].y); ctx.lineTo(q[3].x, q[3].y); ctx.stroke();
      // sleepers
      ctx.strokeStyle = '#4e3522'; ctx.lineWidth = Math.max(1, 1.5 * zoom);
      for (let t = 0.16; t <= 0.96; t += 0.22) {
        const tx = cx + dx * t, ty = cy + dy * t;
        ctx.beginPath(); ctx.moveTo(tx + px * half * 0.9, ty + py * half * 0.9); ctx.lineTo(tx - px * half * 0.9, ty - py * half * 0.9); ctx.stroke();
      }
      // twin steel rails
      for (const off of [-half * 0.42, half * 0.42]) {
        ctx.strokeStyle = '#30353a'; ctx.lineWidth = Math.max(1.5, 2.4 * zoom);
        ctx.beginPath(); ctx.moveTo(cx + px * off, cy + py * off); ctx.lineTo(cx + dx + px * off, cy + dy + py * off); ctx.stroke();
        ctx.strokeStyle = '#cdd4d9'; ctx.lineWidth = Math.max(1, 1.1 * zoom);
        ctx.beginPath(); ctx.moveTo(cx + px * off, cy + py * off); ctx.lineTo(cx + dx + px * off, cy + dy + py * off); ctx.stroke();
      }
    };
    function ptLocal(px, py) { return { x: px, y: py }; }
    if (!mask) {
      // single disconnected stretch, north-south
      drawTrack(hw * 0.34, -hh * 0.34);
      drawTrack(-hw * 0.34, hh * 0.34);
    } else {
      for (const [bit, dx, dy] of dirs) if (mask & bit) drawTrack(dx, dy);
    }
    if (tile.bridge) {
      ctx.strokeStyle = '#8e1f18'; ctx.lineWidth = Math.max(2, 3 * zoom);
      ctx.beginPath(); ctx.moveTo(cx - hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx + hw, cy); ctx.stroke();
      ctx.strokeStyle = '#d94835'; ctx.lineWidth = Math.max(1, 1.4 * zoom);
      ctx.beginPath(); ctx.moveTo(cx - hw, cy - 1); ctx.lineTo(cx, cy + hh - 1); ctx.lineTo(cx + hw, cy - 1); ctx.stroke();
      ctx.fillStyle = '#f08a70';
      for (const p of [[cx - hw, cy], [cx, cy + hh], [cx + hw, cy]]) ctx.fillRect(Math.round(p[0] - 2 * zoom), Math.round(p[1] - 8 * zoom), Math.max(2, 3 * zoom), Math.max(4, 8 * zoom));
    }
  }
  drawPipe(tile, x, y, cx, cy, hw, hh, zoom) {
    const ctx = this.ctx, st = this.state;
    if (!st) return;
    const i = y * st.size + x;
    const mask = pipeMask(st, x, y);
    const w = st._water;
    const active = !!(w && w.active && w.active[i]);
    const outer = active ? '#0b3a70' : '#2b3446';
    const core = active ? '#59d4ff' : '#72819b';
    const lw = Math.max(2, Math.round(5 * zoom * DETAIL_K));
    const edgePts = [
      [1, cx + hw / 2, cy - hh / 2], [2, cx + hw / 2, cy + hh / 2],
      [4, cx - hw / 2, cy + hh / 2], [8, cx - hw / 2, cy - hh / 2],
    ];
    ctx.lineCap = 'square';
    for (const [bit, ex, ey] of edgePts) {
      if (!(mask & bit)) continue;
      ctx.strokeStyle = outer; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = core; ctx.lineWidth = Math.max(1, Math.round(2 * zoom));
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    }
    // Junction box
    const r = Math.max(3, Math.round(6 * zoom * DETAIL_K));
    ctx.fillStyle = outer;
    ctx.fillRect(Math.round(cx - r), Math.round(cy - r * 0.7), r * 2, Math.round(r * 1.4));
    ctx.fillStyle = core;
    ctx.fillRect(Math.round(cx - r * 0.55), Math.round(cy - r * 0.35), Math.round(r * 1.1), Math.round(r * 0.7));
    if (active) {
      ctx.fillStyle = '#d8f6ff';
      ctx.fillRect(Math.round(cx - 1 * zoom), Math.round(cy - 4 * zoom), Math.round(2 * zoom), Math.round(2 * zoom));
    }
    // Pump / tower node markers
    const b = tile.building != null ? st.buildings.find(b => b.id === tile.building) : null;
    if (b && (b.kind === 'pump' || b.kind === 'water-tower')) {
      ctx.fillStyle = b.powered && active ? '#f2c14e' : '#9a3b30';
      ctx.fillRect(Math.round(cx - 5 * zoom), Math.round(cy - 12 * zoom), Math.round(10 * zoom), Math.round(8 * zoom));
      ctx.fillStyle = '#17357f';
      ctx.fillRect(Math.round(cx - 3 * zoom), Math.round(cy - 10 * zoom), Math.round(6 * zoom), Math.round(4 * zoom));
    }
  }
  drawWireItem(item) {
    const st = this.state, ctx = this.ctx;
    if (!st) return;
    const t = st.terrain, zoom = this.camera.zoom * DETAIL_K;
    const { x, y, elev } = item;
    const c = this.tileScreen(x, y, elev);
    const mask = wireMask(st, x, y);
    const dirs = [
      [1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0],
    ];
    ctx.strokeStyle = '#26221d';
    ctx.lineWidth = Math.max(1, 1.4 * zoom);
    for (const [bit, dx, dy] of dirs) {
      if (!(mask & bit)) continue;
      const nx = x + dx, ny = y + dy;
      const ne = t.height[ny * t.size + nx] || 0;
      const n = this.tileScreen(nx, ny, ne);
      const sag = 4 * zoom;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 14 * zoom);
      ctx.quadraticCurveTo((c.x + n.x) / 2, (c.y + n.y) / 2 - 12 * zoom + sag, n.x, n.y - 14 * zoom);
      ctx.stroke();
    }
    // Pylon: wooden pole with two crossarms and a tiny insulator.
    const ph = 23 * zoom, arm = 8 * zoom;
    ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = Math.max(2, 2.2 * zoom); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x, c.y - ph); ctx.stroke();
    ctx.strokeStyle = '#6f5a42'; ctx.lineWidth = Math.max(1, 1.4 * zoom);
    ctx.beginPath(); ctx.moveTo(c.x, c.y - 2 * zoom); ctx.lineTo(c.x, c.y - ph - 1); ctx.stroke();
    ctx.strokeStyle = '#2c2117'; ctx.lineWidth = Math.max(1, 1.5 * zoom);
    ctx.beginPath(); ctx.moveTo(c.x - arm, c.y - ph + 3 * zoom); ctx.lineTo(c.x + arm, c.y - ph + 3 * zoom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c.x - arm * 0.7, c.y - ph + 8 * zoom); ctx.lineTo(c.x + arm * 0.7, c.y - ph + 8 * zoom); ctx.stroke();
    ctx.fillStyle = '#d9d2bd';
    ctx.fillRect(Math.round(c.x - arm - 1), Math.round(c.y - ph + 2 * zoom), Math.max(2, 2 * zoom), Math.max(2, 2 * zoom));
    ctx.fillRect(Math.round(c.x + arm - 1), Math.round(c.y - ph + 2 * zoom), Math.max(2, 2 * zoom), Math.max(2, 2 * zoom));
  }

  drawBuildingItem(item) {
    const ctx = this.ctx, st = this.state, b = item.building;
    if (!st) return;
    const zoom = this.camera.zoom, s = st.size;
    const cxCell = b.x + Math.floor(b.w / 2), cyCell = b.y + Math.floor(b.h / 2);
    const elev = st.terrain.height[cyCell * s + cxCell] || 0;
    const g = footprintGeometry(b.x, b.y, b.w, b.h, { size: s, rot: this.camera.rot, elevation: elev });
    const c = this.worldToScreen(g.center.x, g.center.y);
    const spr = getBuildingSprite(b);
    if (this.underground) ctx.globalAlpha = 0.28;
    ctx.drawImage(spr.canvas, Math.round(c.x - spr.ax * zoom), Math.round(c.y - spr.ay * zoom), Math.round(spr.w * zoom), Math.round(spr.h * zoom));
    if (this.underground) ctx.globalAlpha = 1;
  }


  drawPreview() {
    const ctx = this.ctx, t = this.terrain, p = this.preview;
    if (!t || !p || !p.cells?.length) return;
    const fills = {
      'zone-r': 'rgba(58,155,72,0.40)', 'zone-c': 'rgba(63,111,212,0.40)', 'zone-i': 'rgba(213,165,46,0.44)',
      bulldoze: 'rgba(255,110,80,0.32)',
    };
    ctx.fillStyle = p.valid === false ? 'rgba(255,80,60,0.32)' : (fills[p.tool] || 'rgba(255,238,150,0.30)');
    ctx.strokeStyle = p.valid === false ? 'rgba(120,20,10,0.7)' : 'rgba(30,26,12,0.55)';
    ctx.lineWidth = 1;
    for (let ci = 0; ci < p.cells.length; ci++) {
      const c = p.cells[ci];
      if (c.x < 0 || c.y < 0 || c.x >= t.size || c.y >= t.size) continue;
      const i = c.y * t.size + c.x;
      const elev = t.height[i];
      const scr = this.tileScreen(c.x, c.y, elev);
      const hw = HALF_W * this.camera.zoom, hh = HALF_H * this.camera.zoom;
      ctx.beginPath();
      ctx.moveTo(scr.x, scr.y - hh); ctx.lineTo(scr.x + hw, scr.y); ctx.lineTo(scr.x, scr.y + hh); ctx.lineTo(scr.x - hw, scr.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // Outline the final footprint boundary of a dragged rectangle.
    if (p.tool && (p.tool.startsWith('zone-') || p.tool === 'bulldoze')) {
      const xs = p.cells.map(c => c.x), ys = p.cells.map(c => c.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const elev = t.height[Math.floor((y0 + y1) / 2) * t.size + Math.floor((x0 + x1) / 2)] || 0;
      const g = footprintGeometry(x0, y0, x1 - x0 + 1, y1 - y0 + 1, { size: t.size, rot: this.camera.rot, elevation: elev });
      const pts = g.polygon.map(q => this.worldToScreen(q.x, q.y));
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.lineWidth = 2.5; ctx.strokeStyle = p.valid === false ? '#6b120a' : '#1b1b1b'; ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = p.valid === false ? '#ffb0a6' : '#fff7c2'; ctx.stroke();
    }
  }

  drawLandmarkItem(item) {
    const ctx = this.ctx, st = this.state, zoom = this.camera.zoom;
    if (!st) return;
    const tile = st.tiles[item.i];
    const c = this.tileScreen(item.x, item.y, item.elev);
    const cx = c.x, cy = c.y;
    const z = zoom * DETAIL_K;
    ctx.lineJoin = 'miter';
    // stone pad
    ctx.fillStyle = '#b9b4a4'; ctx.strokeStyle = '#2b2820'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, cy - 8 * z); ctx.lineTo(cx + 16 * z, cy); ctx.lineTo(cx, cy + 8 * z); ctx.lineTo(cx - 16 * z, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (tile.landmark === 'fountain') {
      ctx.fillStyle = '#3b7fd4'; ctx.beginPath(); ctx.ellipse(cx, cy - 3 * z, 10 * z, 5 * z, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9fd6ff'; ctx.fillRect(Math.round(cx - 1.5 * z), Math.round(cy - 17 * z), Math.max(2, 3 * z), Math.round(10 * z));
      ctx.fillStyle = '#e8e2d0'; ctx.fillRect(Math.round(cx - 3 * z), Math.round(cy - 7 * z), Math.round(6 * z), Math.round(5 * z));
    } else if (tile.landmark === 'arch') {
      ctx.strokeStyle = '#7a5a12'; ctx.lineWidth = Math.max(3, 5 * z);
      ctx.beginPath(); ctx.moveTo(cx - 10 * z, cy - 2 * z); ctx.lineTo(cx - 10 * z, cy - 20 * z); ctx.quadraticCurveTo(cx, cy - 30 * z, cx + 10 * z, cy - 20 * z); ctx.lineTo(cx + 10 * z, cy - 2 * z); ctx.stroke();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = Math.max(2, 3 * z);
      ctx.beginPath(); ctx.moveTo(cx - 10 * z, cy - 3 * z); ctx.lineTo(cx - 10 * z, cy - 20 * z); ctx.quadraticCurveTo(cx, cy - 29 * z, cx + 10 * z, cy - 20 * z); ctx.lineTo(cx + 10 * z, cy - 3 * z); ctx.stroke();
    } else if (tile.landmark === 'monument') {
      ctx.fillStyle = '#8f8b7f'; ctx.beginPath(); ctx.moveTo(cx - 5 * z, cy - 4 * z); ctx.lineTo(cx - 3 * z, cy - 28 * z); ctx.lineTo(cx, cy - 34 * z); ctx.lineTo(cx + 3 * z, cy - 28 * z); ctx.lineTo(cx + 5 * z, cy - 4 * z); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c8c2b2'; ctx.fillRect(Math.round(cx - 2 * z), Math.round(cy - 26 * z), Math.max(1.5, 2 * z), Math.round(20 * z));
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(Math.round(cx - 2 * z), Math.round(cy - 35 * z), Math.max(2, 4 * z), Math.max(2, 4 * z));
    } else {
      // civic plaza with star medallion
      ctx.fillStyle = '#6f9f48'; polygon(ctx, [pt(cx, cy - 11 * z), pt(cx + 19 * z, cy), pt(cx, cy + 11 * z), pt(cx - 19 * z, cy)], '#6f8f5a', '#2b2820', 1);
      ctx.fillStyle = '#f2c14e'; ctx.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = (k % 2 ? 4 : 9) * z; const px = cx + Math.cos(a) * rr, py = cy - 3 * z + Math.sin(a) * rr * 0.55; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3f6fae'; ctx.fillRect(Math.round(cx - 1.5 * z), Math.round(cy - 24 * z), Math.max(2, 3 * z), Math.round(14 * z));
    }
  }

  drawDisasterFx() {
    const st = this.state, ctx = this.ctx;
    if (!st) return;
    const zoom = this.camera.zoom * DETAIL_K, time = this.time;
    // Fires on buildings
    for (const f of st.fires || []) {
      const b = st.buildings.find(b => b.id === f.buildingId);
      if (!b) continue;
      const s = st.size;
      const cx = b.x + (b.w - 1) / 2, cy = b.y + (b.h - 1) / 2;
      const elev = st.terrain.height[Math.round(cy) * s + Math.round(cx)] || 0;
      const g = footprintGeometry(b.x, b.y, b.w, b.h, { size: s, rot: this.camera.rot, elevation: elev });
      const c = this.worldToScreen(g.center.x, g.center.y);
      const baseY = c.y - (b.w + b.h) * 4 * zoom - 8 * zoom;
      // smoke plume
      for (let k = 0; k < 4; k++) {
        const ph = (time * 0.9 + k * 0.27) % 1;
        const sx = c.x + Math.sin(time * 2 + k) * 5 * zoom + ph * 10 * zoom;
        const sy = baseY - 16 * zoom - ph * 34 * zoom;
        ctx.globalAlpha = 0.45 * (1 - ph);
        ctx.fillStyle = k % 2 ? '#3b3734' : '#59534e';
        ctx.beginPath(); ctx.arc(sx, sy, (5 + ph * 7) * zoom, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // flame tongues
      for (let k = 0; k < 3; k++) {
        const fx = c.x + (k - 1) * 7 * zoom;
        const h = (17 + Math.sin(time * 9 + k * 2.1) * 5 + k * 3) * zoom;
        const fw = (8 - k) * zoom;
        ctx.fillStyle = '#a8241a';
        ctx.beginPath(); ctx.moveTo(fx - fw, baseY); ctx.lineTo(fx, baseY - h - 4 * zoom); ctx.lineTo(fx + fw, baseY); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ef7a20';
        ctx.beginPath(); ctx.moveTo(fx - fw * 0.62, baseY); ctx.lineTo(fx + Math.sin(time * 7 + k) * 2 * zoom, baseY - h * 0.78); ctx.lineTo(fx + fw * 0.62, baseY); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath(); ctx.moveTo(fx - fw * 0.28, baseY); ctx.lineTo(fx, baseY - h * 0.46); ctx.lineTo(fx + fw * 0.28, baseY); ctx.closePath(); ctx.fill();
      }
    }
    // Tornado funnel (one-month visual after a strike)
    if (st.tornadoFx && st.tornadoFx.monthsLeft > 0) {
      const p = st.tornadoFx;
      const scr = this.tileScreen(p.x ?? 0, p.y ?? 0, st.terrain.height[(p.y ?? 0) * st.size + (p.x ?? 0)] || 0);
      ctx.save();
      ctx.globalAlpha = 0.82;
      for (let k = 0; k < 9; k++) {
        const w = (22 - k * 2.2) * zoom, y = scr.y - k * 9 * zoom;
        ctx.fillStyle = k % 2 ? '#6e737a' : '#8b9198';
        ctx.beginPath(); ctx.ellipse(scr.x + Math.sin(time * 5 + k) * 4 * zoom, y, w, w * 0.42, 0, Math.PI, 0); ctx.lineTo(scr.x, y); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(235,240,245,0.5)'; ctx.lineWidth = 2 * zoom;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath(); ctx.ellipse(scr.x, scr.y - k * 16 * zoom, (20 - k * 3) * zoom, 5 * zoom, 0.2, 0.3 + time, 2.3 + time); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Small yellow lightning badge marks zoned tiles that still lack power.
  drawPowerWarnings() {
    const st = this.state;
    if (!st || this.underground) return;
    const p = st._power;
    if (!p) return;
    const ctx = this.ctx, t = st.terrain, zoom = this.camera.zoom * DETAIL_K;
    const size = st.size;
    const drawBadge = (x, y) => {
      ctx.fillStyle = '#1b1b1b';
      ctx.fillRect(Math.round(x - 6 * zoom), Math.round(y - 6 * zoom), Math.round(12 * zoom), Math.round(12 * zoom));
      ctx.fillStyle = '#f2c14e';
      const u = zoom;
      ctx.beginPath();
      ctx.moveTo(x + 1 * u, y - 5 * u); ctx.lineTo(x - 3 * u, y + 1 * u); ctx.lineTo(x, y + 1 * u);
      ctx.lineTo(x - 1 * u, y + 5 * u); ctx.lineTo(x + 4 * u, y - 1 * u); ctx.lineTo(x + 1 * u, y - 1 * u);
      ctx.closePath(); ctx.fill();
    };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const tile = st.tiles[i];
      if (!tile || tile.building != null) continue;
      if (!tile.zone) continue;
      if (p.tileGrid[i] && !p.shortage) continue;
      const scr = this.tileScreen(x, y, t.height[i]);
      if (scr.x < -20 || scr.y < -20 || scr.x > this.cssW + 20 || scr.y > this.cssH + 20) continue;
      drawBadge(scr.x + 10 * zoom, scr.y - 4 * zoom);
    }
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
    const st = this.state, ctx = this.ctx;
    if (!st) return;
    if (st.flags?.dayNight !== false && !this.reducedMotion) {
      const a = dayNightFactor(this.time + 20);
      if (a > 0.004) {
        ctx.fillStyle = `rgba(10, 20, 52, ${a.toFixed(3)})`;
        ctx.fillRect(0, 0, this.cssW, this.cssH);
      }
    }
  }

  drawAmbient() {
    const st = this.state, ctx = this.ctx, t = this.terrain;
    if (!st || this.reducedMotion) return;
    const zoom = this.camera.zoom, rot = this.camera.rot, size = st.size;
    const toScreen = (fx, fy, elev = 0) => {
      const p = fractionalTileToScreen(fx, fy, { size, rot, elevation: elev });
      return this.worldToScreen(p.x, p.y);
    };
    // Smoke from factories and power plants
    for (const b of st.buildings) {
      if (b.abandoned || !(b.type === 'I' || b.kind === 'plant')) continue;
      const spr = getBuildingSprite(b);
      const emitters = spr.meta?.smoke || [];
      if (!emitters.length && b.type !== 'I') continue;
      const cxCell = b.x + Math.floor(b.w / 2), cyCell = b.y + Math.floor(b.h / 2);
      const elev = t.height[cyCell * size + cxCell] || 0;
      const g = footprintGeometry(b.x, b.y, b.w, b.h, { size, rot, elevation: elev });
      const c = this.worldToScreen(g.center.x, g.center.y);
      const use = emitters.length ? emitters : [{ dx: 18, dy: -34 }];
      for (const em of use) {
        for (let k = 0; k < 3; k++) {
          const ph = ((this.time * 0.35 + k * 0.33 + (b.id % 7) * 0.11) % 1);
          const px = c.x + (em.dx + ph * 16 + Math.sin(this.time + k) * 3) * zoom;
          const py = c.y + (em.dy - ph * 38) * zoom;
          ctx.globalAlpha = 0.28 * (1 - ph);
          ctx.fillStyle = k % 2 ? '#d9d6cf' : '#b9b6ae';
          ctx.beginPath(); ctx.arc(px, py, (3 + ph * 7) * zoom, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    // Cars on connected road tiles
    for (const car of ambientCars(st, this.time)) {
      const i = Math.floor(car.fy) * size + Math.floor(car.fx);
      const elev = t.water[i] ? 0 : (t.height[i] || 0);
      const p = toScreen(car.fx, car.fy, elev);
      if (p.x < -10 || p.y < -10 || p.x > this.cssW + 10 || p.y > this.cssH + 10) continue;
      const w = 6 * zoom, h = 3.4 * zoom;
      ctx.fillStyle = '#141414'; ctx.fillRect(Math.round(p.x - w / 2), Math.round(p.y - 1), Math.round(w), Math.round(h + 1));
      ctx.fillStyle = car.color; ctx.fillRect(Math.round(p.x - w / 2 + 1), Math.round(p.y), Math.round(w - 2), Math.round(h));
      ctx.fillStyle = '#b9dcf6'; ctx.fillRect(Math.round(p.x - 1), Math.round(p.y), Math.round(2 * zoom), Math.round(h * 0.6));
    }
    // Birds drifting across the sky
    for (const b of birdFlock(this.time)) {
      ctx.strokeStyle = 'rgba(30,34,38,0.75)'; ctx.lineWidth = Math.max(1, 1.3 * zoom);
      ctx.beginPath();
      ctx.moveTo(b.x - 5, b.y); ctx.lineTo(b.x, b.y - 2 - b.flap * 2); ctx.lineTo(b.x + 5, b.y);
      ctx.stroke();
    }
  }
}

function itemX(i, size) { return i % size; }
function itemY(i, size) { return Math.floor(i / size); }
