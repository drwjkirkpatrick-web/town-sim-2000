// Procedural isometric building sprites drawn to cached canvases. Prompt 13
// introduces the five power plants; later prompts add zone architecture and
// civic services to the same factory. All art is original and code-drawn.
import { HALF_W, HALF_H } from '../core/iso.js';
import { styleFor } from './variety.js';
import { getRenderAsset } from './renderAssets.js';

const OUTLINE = '#1b1a17';
const cache = new Map();
let version = 0;

export function spriteCacheStats() {
  return { size: cache.size, version };
}
export function clearSpriteCache() { cache.clear(); version++; }

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.lineJoin = 'miter';
  return { canvas: c, ctx };
}
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const pt = (x, y) => ({ x, y });

function polygon(ctx, pts, fill, stroke = OUTLINE, lw = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, Math.round(r + 255 * amt)));
  g = Math.max(0, Math.min(255, Math.round(g + 255 * amt)));
  b = Math.max(0, Math.min(255, Math.round(b + 255 * amt)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function geom(w, h) {
  const halfW = (w + h) * HALF_W / 2;
  const halfH = (w + h) * HALF_H / 2;
  return {
    w, h, halfW, halfH,
    T: pt(0, -halfH), R: pt(halfW, 0), B: pt(0, halfH), L: pt(-halfW, 0),
  };
}

function extrude(ctx, T, R, B, L, height, left, right, roof, stroke = OUTLINE) {
  const Tp = pt(T.x, T.y - height), Rp = pt(R.x, R.y - height), Bp = pt(B.x, B.y - height), Lp = pt(L.x, L.y - height);
  polygon(ctx, [L, B, Bp, Lp], left, stroke, 1);
  polygon(ctx, [B, R, Rp, Bp], right, stroke, 1);
  polygon(ctx, [Tp, Rp, Bp, Lp], roof, stroke, 1);
  return { Tp, Rp, Bp, Lp };
}

function panes(ctx, A, B, rows, cols, yTop, rowH, paneH, color, frame = null) {
  const dx = B.x - A.x, dy = B.y - A.y;
  for (let r = 0; r < rows; r++) {
    const y0 = yTop + r * rowH;
    for (let c = 0; c < cols; c++) {
      const t0 = (c + 0.18) / cols, t1 = (c + 0.82) / cols;
      const left = A.x + dx * t0 + 0 * y0, top0 = A.y + dy * t0 - y0 - paneH;
      const right = A.x + dx * t1, top1 = A.y + dy * t1 - y0 - paneH;
      const bl = A.x + dx * t0, bot0 = A.y + dy * t0 - y0;
      const br = A.x + dx * t1, bot1 = A.y + dy * t1 - y0;
      polygon(ctx, [pt(left, top0), pt(right, top1), pt(br, bot1), pt(bl, bot0)], color, frame || color, 1);
    }
  }
}

function stack(ctx, x, baseY, w, h, color, band = '#8e2f24', cap = '#4a4a46') {
  const topY = baseY - h;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - w / 2), Math.round(topY), w, h);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x - w / 2) + 0.5, Math.round(topY) + 0.5, w - 1, h - 1);
  // shaded right third
  ctx.fillStyle = shade(color, -0.16);
  ctx.fillRect(Math.round(x + w * 0.18), Math.round(topY), Math.round(w * 0.28), h);
  // brick bands
  for (let k = 1; k <= 2; k++) {
    ctx.fillStyle = band;
    ctx.fillRect(Math.round(x - w / 2), Math.round(topY + h * (k / 3)), w, 2);
  }
  ctx.fillStyle = cap;
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(topY), w / 2, Math.max(2, w * 0.22), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.stroke();
}

function coolingTower(ctx, x, baseY, w, h, color = '#c4c1b6', stripe = '#b23a2c') {
  const topW = w * 0.74, midW = w * 0.62;
  const top = baseY - h;
  polygon(ctx, [
    pt(x - w / 2, baseY), pt(x + w / 2, baseY), pt(x + midW / 2, baseY - h * 0.45),
    pt(x + topW / 2, top), pt(x - topW / 2, top), pt(x - midW / 2, baseY - h * 0.45),
  ], color, OUTLINE, 1);
  // shaded right side
  polygon(ctx, [
    pt(x + w * 0.12, baseY), pt(x + w / 2, baseY), pt(x + midW / 2, baseY - h * 0.45),
    pt(x + topW / 2, top), pt(x + topW * 0.1, top), pt(x + midW * 0.1, baseY - h * 0.45),
  ], shade(color, -0.15), null);
  ctx.fillStyle = stripe;
  ctx.fillRect(Math.round(x - topW / 2), Math.round(top + 3), Math.round(topW), 3);
  ctx.fillStyle = '#5a5a55';
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(top), topW / 2, Math.max(2.5, topW * 0.18), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.stroke();
}

function tank(ctx, x, baseY, w, h, body = '#e6e0d0', band = '#d0662c') {
  const top = baseY - h;
  ctx.fillStyle = body;
  ctx.fillRect(Math.round(x - w / 2), Math.round(top), w, h);
  ctx.fillStyle = shade(body, -0.16);
  ctx.fillRect(Math.round(x + w * 0.16), Math.round(top), Math.round(w * 0.34), h);
  ctx.fillStyle = band;
  ctx.fillRect(Math.round(x - w / 2), Math.round(top + h * 0.32), w, Math.max(2, h * 0.16));
  ctx.fillStyle = shade(body, -0.28);
  ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(top), w / 2, Math.max(2, w * 0.22), 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.stroke();
  ctx.strokeRect(Math.round(x - w / 2) + 0.5, Math.round(top) + 0.5, w - 1, h - 1);
}

function plinth(ctx, G, fill = '#a5a294') {
  const s = 0.97;
  polygon(ctx, [pt(G.T.x * s, G.T.y * s), pt(G.R.x * s, G.R.y * s), pt(G.B.x * s, G.B.y * s), pt(G.L.x * s, G.L.y * s)], fill, '#4a4944', 1);
  // curb highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(G.T.x * s + 0.5, G.T.y * s + 0.5); ctx.lineTo(G.L.x * s + 1, G.L.y * s); ctx.stroke();
}

// ---- Power plants ---------------------------------------------------------
function drawCoal(ctx, G, b) {
  plinth(ctx, G, '#9f9c90');
  // cooling tower back-left
  coolingTower(ctx, -G.halfW * 0.36, -G.halfH * 0.15, 26, 52);
  // two smokestacks back-right
  stack(ctx, G.halfW * 0.30, -G.halfH * 0.28, 12, 64, '#8e8c84', '#9d3528');
  stack(ctx, G.halfW * 0.48, -G.halfH * 0.05, 10, 50, '#89877f', '#9d3528');
  // boiler hall
  const k = 0.62;
  const T = pt(G.T.x * k, G.T.y * k + 10), R = pt(G.R.x * k, G.R.y * k), B = pt(G.B.x * k, G.B.y * k), L = pt(G.L.x * k, G.L.y * k + 10);
  const H = 28;
  extrude(ctx, T, R, B, L, H, '#7a5d4a', '#5d4435', '#55514a');
  const baseY = B.y;
  panes(ctx, L, B, 2, 5, 4, 10, 5, '#f2c14e');
  panes(ctx, B, R, 2, 5, 4, 10, 5, '#e8b24a');
  // roof vents
  ctx.fillStyle = '#3d3b36';
  ctx.fillRect(Math.round(B.x - 18), Math.round(baseY - H - 2), 16, 6);
  // lightning bolt sign
  ctx.fillStyle = '#f2c14e';
  const bx = B.x - 1, by = baseY - H + 2;
  polygon(ctx, [pt(bx + 3, by), pt(bx - 3, by + 8), pt(bx + 1, by + 8), pt(bx - 2, by + 17), pt(bx + 6, by + 6), pt(bx + 2, by + 6)], '#f2c14e', '#4d3b0a', 1);
  // coal pile at front-left
  polygon(ctx, [pt(-G.halfW * 0.55, G.halfH * 0.15), pt(-G.halfW * 0.2, G.halfH * 0.06), pt(-G.halfW * 0.05, G.halfH * 0.34), pt(-G.halfW * 0.5, G.halfH * 0.42)], '#2b2a2d', '#111', 1);
  ctx.fillStyle = '#4b4a4e';
  ctx.fillRect(Math.round(-G.halfW * 0.42), Math.round(G.halfH * 0.25), 4, 2);
  ctx.fillRect(Math.round(-G.halfW * 0.3), Math.round(G.halfH * 0.32), 5, 2);
  return { height: 70, smoke: [{ dx: G.halfW * 0.30, dy: -G.halfH * 0.28 - 66 }, { dx: G.halfW * 0.48, dy: -G.halfH * 0.05 - 52 }, { dx: -G.halfW * 0.36, dy: -G.halfH * 0.15 - 55 }] };
}

function drawOil(ctx, G) {
  plinth(ctx, G, '#a8a497');
  stack(ctx, G.halfW * 0.36, -G.halfH * 0.12, 11, 52, '#8a8880', '#c7682e');
  const k = 0.58;
  const T = pt(G.T.x * k, G.T.y * k + 12), R = pt(G.R.x * k, G.R.y * k), B = pt(G.B.x * k, G.B.y * k), L = pt(G.L.x * k, G.L.y * k + 12);
  extrude(ctx, T, R, B, L, 22, '#8a6a4e', '#6b503b', '#4e4a43');
  panes(ctx, L, B, 1, 4, 5, 8, 5, '#f2c14e');
  panes(ctx, B, R, 1, 4, 5, 8, 5, '#e3ae44');
  tank(ctx, -G.halfW * 0.42, G.halfH * 0.36, 22, 22, '#e9e2cf', '#d0662c');
  tank(ctx, -G.halfW * 0.16, G.halfH * 0.44, 22, 22, '#e9e2cf', '#d0662c');
  tank(ctx, G.halfW * 0.12, G.halfH * 0.42, 20, 20, '#ded7c4', '#c25a22');
  return { height: 58, smoke: [{ dx: G.halfW * 0.36, dy: -G.halfH * 0.12 - 54 }] };
}

function drawWind(ctx, G) {
  // grassy pad
  polygon(ctx, [pt(G.T.x * 0.95, G.T.y * 0.95), pt(G.R.x * 0.95, G.R.y * 0.95), pt(G.B.x * 0.95, G.B.y * 0.95), pt(G.L.x * 0.95, G.L.y * 0.95)], '#6d9a4a', '#385c2c', 1);
  const spots = [
    { x: -G.halfW * 0.38, y: -G.halfH * 0.15, h: 46, a: 0.3 },
    { x: G.halfW * 0.30, y: -G.halfH * 0.34, h: 52, a: 1.2 },
    { x: -G.halfW * 0.10, y: G.halfH * 0.28, h: 50, a: 2.1 },
    { x: G.halfW * 0.46, y: G.halfH * 0.22, h: 42, a: 0.7 },
  ];
  for (const s of spots) {
    const topY = s.y - s.h;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
    polygon(ctx, [pt(s.x - 3, s.y), pt(s.x + 3, s.y), pt(s.x + 1.5, topY), pt(s.x - 1.5, topY)], '#eeeade', OUTLINE, 1);
    // blades
    for (let k = 0; k < 3; k++) {
      const ang = s.a + k * Math.PI * 2 / 3;
      const tip = pt(s.x + Math.cos(ang) * 18, topY + Math.sin(ang) * 18 - 4);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(s.x, topY); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      ctx.strokeStyle = '#f7f4e8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, topY); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
    ctx.fillStyle = '#d8d3c4'; ctx.beginPath(); ctx.arc(s.x, topY, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.stroke();
  }
  // small inverter shed
  polygon(ctx, [pt(26, 20), pt(38, 26), pt(26, 32), pt(14, 26)], '#c9c5b6', OUTLINE, 1);
  return { height: 58, smoke: [] };
}

function drawSolar(ctx, G) {
  plinth(ctx, G, '#b8b6a8');
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const by = -G.halfH * 0.45 + r * G.halfH * 0.38;
    const cx = -G.halfW * 0.38 + r * 12;
    for (let c = 0; c < 3; c++) {
      const x = cx + c * 24;
      // support legs
      ctx.fillStyle = '#555'; ctx.fillRect(Math.round(x + 7), Math.round(by + 4), 2, 8); ctx.fillRect(Math.round(x + 19), Math.round(by - 1), 2, 8);
      polygon(ctx, [pt(x, by - 4), pt(x + 18, by + 5), pt(x + 26, by - 7), pt(x + 8, by - 16)], '#234a91', '#0d2148', 1);
      // cell glint lines
      ctx.strokeStyle = '#6fa1e8'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 6, by - 9); ctx.lineTo(x + 18, by - 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 12, by - 13); ctx.lineTo(x + 23, by - 7); ctx.stroke();
    }
  }
  // inverter cabinet
  polygon(ctx, [pt(G.halfW * 0.38, G.halfH * 0.24), pt(G.halfW * 0.54, G.halfH * 0.14), pt(G.halfW * 0.54, G.halfH * 0.34), pt(G.halfW * 0.38, G.halfH * 0.44)], '#8b8a82', OUTLINE, 1);
  return { height: 34, smoke: [] };
}

function drawNuclear(ctx, G) {
  plinth(ctx, G, '#a6a49b');
  coolingTower(ctx, -G.halfW * 0.32, -G.halfH * 0.05, 32, 60, '#cfccc0', '#3b6fb8');
  coolingTower(ctx, G.halfW * 0.22, -G.halfH * 0.30, 28, 52, '#c7c4b8', '#3b6fb8');
  // containment dome
  const dx = G.halfW * 0.34, dy = G.halfH * 0.26;
  polygon(ctx, [pt(dx - 18, dy), pt(dx + 18, dy), pt(dx + 18, dy - 20), pt(dx - 18, dy - 20)], '#d6d3c8', OUTLINE, 1);
  ctx.fillStyle = '#e4e1d6'; ctx.beginPath(); ctx.ellipse(dx, dy - 20, 18, 16, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.stroke();
  ctx.strokeStyle = OUTLINE; ctx.beginPath(); ctx.moveTo(dx - 18, dy - 20); ctx.lineTo(dx + 18, dy - 20); ctx.stroke();
  // reactor block front-left
  const k = 0.38;
  extrude(ctx, pt(G.T.x * k, G.T.y * k + 24), pt(G.R.x * k, G.R.y * k + 16), pt(G.B.x * k, G.B.y * k + 10), pt(G.L.x * k, G.L.y * k + 28), 24, '#8b8f9a', '#6b6f7a', '#4c4f58');
  panes(ctx, pt(-24, 18), pt(0, 30), 1, 3, 5, 8, 4, '#8ec7f2');
  return { height: 68, smoke: [{ dx: -G.halfW * 0.32, dy: -G.halfH * 0.05 - 62 }, { dx: G.halfW * 0.22, dy: -G.halfH * 0.30 - 54 }] };
}

function drawPump(ctx, G) {
  plinth(ctx, G, '#a7a497');
  // pipe elbow feeding from the shoreline side
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 9; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-G.halfW * 0.72, G.halfH * 0.12); ctx.lineTo(-G.halfW * 0.18, G.halfH * 0.18); ctx.stroke();
  ctx.strokeStyle = '#3d7fc4'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-G.halfW * 0.72, G.halfH * 0.12); ctx.lineTo(-G.halfW * 0.18, G.halfH * 0.18); ctx.stroke();
  ctx.fillStyle = '#8b8a82'; ctx.fillRect(Math.round(-G.halfW * 0.24), Math.round(G.halfH * 0.1), 10, 12);
  // pump house
  const k = 0.56;
  const T = pt(G.T.x * k, G.T.y * k + 12), R = pt(G.R.x * k, G.R.y * k), B = pt(G.B.x * k, G.B.y * k), L = pt(G.L.x * k, G.L.y * k + 12);
  extrude(ctx, T, R, B, L, 22, '#5d96d2', '#3f73ad', '#254a78');
  panes(ctx, L, B, 1, 2, 5, 9, 5, '#d6f1ff');
  panes(ctx, B, R, 1, 2, 5, 9, 5, '#c3e6ff');
  // valve wheel
  const vx = B.x + 5, vy = B.y - 8;
  ctx.strokeStyle = '#7d241c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(vx, vy, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(vx, vy, 4.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(vx - 4, vy); ctx.lineTo(vx + 4, vy); ctx.moveTo(vx, vy - 4); ctx.lineTo(vx, vy + 4); ctx.stroke();
  // water-drop sign
  polygon(ctx, [pt(T.x + 1, T.y - 20), pt(T.x - 4, T.y - 27), pt(T.x - 3, T.y - 33), pt(T.x + 1, T.y - 36), pt(T.x + 5, T.y - 33), pt(T.x + 6, T.y - 27)], '#59c7ff', OUTLINE, 1);
  return { height: 32, smoke: [] };
}

function drawWaterTower(ctx, G) {
  plinth(ctx, G, '#a7a497');
  // legs with cross-bracing
  const topY = -40, baseY = 4;
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.lineCap = 'butt';
  for (const dx of [-16, -6, 6, 16]) { ctx.beginPath(); ctx.moveTo(dx, baseY); ctx.lineTo(dx * 0.8, topY + 6); ctx.stroke(); }
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-16, baseY - 4); ctx.lineTo(16, topY + 18); ctx.moveTo(-16, topY + 18); ctx.lineTo(6, baseY - 4); ctx.stroke();
  ctx.strokeStyle = '#8a867b'; ctx.lineWidth = 2;
  for (const dx of [-16, -6, 6, 16]) { ctx.beginPath(); ctx.moveTo(dx, baseY); ctx.lineTo(dx * 0.8, topY + 6); ctx.stroke(); }
  // tank body
  const tw = 48, th = 28;
  ctx.fillStyle = '#6fa5d8'; ctx.fillRect(-tw / 2, topY - th, tw, th);
  ctx.fillStyle = '#3d6ea4'; ctx.fillRect(tw / 2 - 14, topY - th, 14, th);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(-tw / 2 + 0.5, topY - th + 0.5, tw - 1, th - 1);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-tw / 2 + 1, topY - 17, tw - 2, 4);
  ctx.fillStyle = '#22456e'; ctx.beginPath(); ctx.ellipse(0, topY - th, tw / 2, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9e7ff'; ctx.fillRect(-12, topY - th - 3, 10, 2);
  // ladder
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-tw / 2 + 5, topY - th + 6); ctx.lineTo(-tw / 2 + 5, baseY); ctx.moveTo(-tw / 2 + 9, topY - th + 6); ctx.lineTo(-tw / 2 + 9, baseY); ctx.stroke();
  for (let yy = topY - th + 8; yy < baseY; yy += 5) { ctx.beginPath(); ctx.moveTo(-tw / 2 + 5, yy); ctx.lineTo(-tw / 2 + 9, yy); ctx.stroke(); }
  return { height: 76, smoke: [] };
}

// Added zone architecture sprites: inserted before the generic fallback by the
// build step; kept as a separate snippet file for clarity.
function insetBase(G, k, dy = 0) {
  return {
    T: pt(G.T.x * k, G.T.y * k + dy), R: pt(G.R.x * k, G.R.y * k + dy),
    B: pt(G.B.x * k, G.B.y * k + dy), L: pt(G.L.x * k, G.L.y * k + dy),
  };
}

function wallPanel(ctx, A, B, t0, t1, yTop, yBot, fill, stroke = OUTLINE) {
  const p = (t, y) => pt(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t - y);
  polygon(ctx, [p(t0, yTop), p(t1, yTop), p(t1, yBot), p(t0, yBot)], fill, stroke, 1);
}

function roofPyramid(ctx, Tp, Rp, Bp, Lp, roofH, roof) {
  const apex = pt(0, (Tp.y + Bp.y) / 2 - roofH);
  polygon(ctx, [Tp, Lp, apex], shade(roof, -0.22), OUTLINE, 1);
  polygon(ctx, [Tp, Rp, apex], shade(roof, -0.14), OUTLINE, 1);
  polygon(ctx, [Lp, Bp, apex], roof, OUTLINE, 1);
  polygon(ctx, [Bp, Rp, apex], shade(roof, -0.10), OUTLINE, 1);
  return apex;
}

const HOUSE_STYLES = [
  { roof: '#b04834', left: '#e2cfa4', right: '#b89e74', door: '#5a3520', trim: '#6e4a2e' },
  { roof: '#486a9e', left: '#dcd8c8', right: '#b3ae9d', door: '#3c2b20', trim: '#394e74' },
  { roof: '#56824a', left: '#e6d8b8', right: '#bbab8a', door: '#4e3322', trim: '#365a31' },
  { roof: '#8a5a35', left: '#d3c19b', right: '#a8946f', door: '#432a1c', trim: '#5d3b22' },
  { roof: '#a27a2f', left: '#dfd6bf', right: '#b4a98d', door: '#513620', trim: '#74551c' },
  { roof: '#7b4a6c', left: '#e5d9c6', right: '#baab95', door: '#40291e', trim: '#552f49' },
];

function drawHouse(ctx, G, b) {
  const st = styleFor('house', b.variant);
  const v = st.variant;
  const twoStory = st.twoStory || (b.level || 1) >= 2;
  const wallH = twoStory ? 20 : 12 + (v % 3) * 2;
  const k = 0.58 + (v % 4) * 0.03, dy = G.halfH * 0.16;
  const q = insetBase(G, k, dy);
  // front path + yard planting
  polygon(ctx, [pt(G.B.x * 0.16 - 3, G.B.y * 0.9), pt(G.B.x * 0.16 + 5, G.B.y * 0.9), pt(G.B.x * 0.18 + 5, G.B.y * 0.58), pt(G.B.x * 0.18 - 3, G.B.y * 0.58)], '#cbbd9a', null);
  const bushCount = 2 + (v % 3);
  for (let i = 0; i < bushCount; i++) {
    const ox = [-G.halfW * 0.58, G.halfW * 0.52, G.halfW * 0.30, -G.halfW * 0.38][i % 4] + (v % 5);
    const oy = [G.halfH * 0.30, G.halfH * 0.08, -G.halfH * 0.05, G.halfH * 0.42][i % 4];
    ctx.fillStyle = '#2d6a35'; ctx.fillRect(Math.round(ox), Math.round(oy), 4, 4);
    ctx.fillStyle = v % 3 === 0 ? '#7fae58' : '#4c964d'; ctx.fillRect(Math.round(ox), Math.round(oy), 2, 2);
  }
  if (st.hasFlowers) {
    const colors = ['#e58aa5', '#f2c14e', '#e2634b', '#b88be0'];
    for (let i = 0; i < 4; i++) { ctx.fillStyle = colors[(v + i) % colors.length]; ctx.fillRect(Math.round(-G.halfW * 0.5 + i * 5 + (v % 7)), Math.round(G.halfH * 0.42 - (i % 2) * 2), 2, 2); }
  }
  const top = extrude(ctx, q.T, q.R, q.B, q.L, wallH, st.left, st.right, st.roof, OUTLINE);
  // Roof: pyramid, flat modern roof, or low pyramidal with a cross gable.
  let roofH = st.roofStyle === 2 ? 3 : (twoStory ? 10 : 7) + (v % 3) * 2;
  if (st.roofStyle === 2) {
    polygon(ctx, [top.Tp, top.Rp, top.Bp, top.Lp], st.roof, OUTLINE, 1);
    ctx.strokeStyle = st.trim; ctx.lineWidth = 1;
    ctx.strokeRect(top.Tp.x * 0.4 + top.Bp.x * 0.2 - 5, top.Tp.y + 2, 12, 4);
    // solar panel or roof deck
    if (st.hasSolar) {
      polygon(ctx, [pt(top.Lp.x * 0.45, top.Lp.y * 0.45 + 2), pt(top.Lp.x * 0.15, top.Lp.y * 0.15 + 2), pt(top.Lp.x * 0.15 + 13, top.Lp.y * 0.15 - 3), pt(top.Lp.x * 0.45 + 13, top.Lp.y * 0.45 - 3)], '#234a91', '#0d2148', 1);
    }
  } else {
    roofPyramid(ctx, top.Tp, top.Rp, top.Bp, top.Lp, roofH, st.roof);
    if (st.roofStyle === 3) {
      // cross gable bump on the front slope
      const gx = top.Tp.x * 0.28 + top.Rp.x * 0.2, gy = top.Tp.y * 0.28 + top.Rp.y * 0.2 - roofH * 0.2;
      polygon(ctx, [pt(gx - 8, gy + 5), pt(gx, gy - 5), pt(gx + 9, gy + 1), pt(gx + 1, gy + 9)], shade(st.roof, 0.10), OUTLINE, 1);
    }
    if (st.hasDormer) {
      const dx = top.Bp.x * 0.52 + top.Rp.x * 0.18, dy2 = top.Bp.y * 0.52 + top.Rp.y * 0.18 - roofH * 0.44;
      ctx.fillStyle = shade(st.roof, 0.2); ctx.fillRect(Math.round(dx - 5), Math.round(dy2 - 4), 10, 7);
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(dx - 5) + 0.5, Math.round(dy2 - 4) + 0.5, 9, 6);
      ctx.fillStyle = st.win; ctx.fillRect(Math.round(dx - 2), Math.round(dy2 - 2), 4, 3);
      polygon(ctx, [pt(dx - 7, dy2 - 4), pt(dx, dy2 - 8), pt(dx + 7, dy2 - 4)], shade(st.roof, -0.1), OUTLINE, 1);
    }
  }
  // eaves
  ctx.strokeStyle = st.trim; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(top.Lp.x, top.Lp.y); ctx.lineTo(top.Bp.x, top.Bp.y); ctx.lineTo(top.Rp.x, top.Rp.y); ctx.stroke();
  // windows
  const rows = twoStory ? 2 : 1;
  panes(ctx, q.L, q.B, rows, 2, 3, twoStory ? 8 : 6, 4.5, st.win, '#e8e2cf');
  panes(ctx, q.B, q.R, rows, 2, 3, twoStory ? 8 : 6, 4.5, shade(st.win, -0.06), '#d8d2bf');
  if (!st.hasBalcony) {
    // shutters around the ground-floor windows
    ctx.fillStyle = st.trim;
    for (let c = 0; c < 2; c++) { ctx.fillRect(Math.round(q.L.x + (q.B.x - q.L.x) * (0.06 + c * 0.5)), Math.round(q.L.y + (q.B.y - q.L.y) * (0.06 + c * 0.5) - 7), 2, 7); }
  }
  // door with porch canopy on some houses
  wallPanel(ctx, q.B, q.R, 0.10, 0.34, 1, 8.5, st.door, '#2a1a10');
  ctx.fillStyle = st.accent; ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.28), Math.round(q.B.y + (q.R.y - q.B.y) * 0.28 - 4.5), 2, 2);
  if (st.hasPorch) {
    ctx.fillStyle = shade(st.roof, -0.1);
    ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.05), Math.round(q.B.y + (q.R.y - q.B.y) * 0.05 - 10), 15, 2);
    ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.05) + 1, Math.round(q.B.y + (q.R.y - q.B.y) * 0.05 - 8), 2, 8);
    ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.05) + 12, Math.round(q.B.y + (q.R.y - q.B.y) * 0.05 - 8), 2, 8);
  }
  if (st.hasBalcony && twoStory) {
    const by = q.B.y - 11;
    ctx.fillStyle = shade(st.trim, -0.08); ctx.fillRect(Math.round(q.B.x - 8), Math.round(by), 15, 2);
    ctx.strokeStyle = '#5a5448'; ctx.lineWidth = 1;
    for (let x = -7; x <= 6; x += 4) { ctx.beginPath(); ctx.moveTo(Math.round(q.B.x + x), Math.round(by - 1)); ctx.lineTo(Math.round(q.B.x + x), Math.round(by - 6)); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(Math.round(q.B.x - 7), Math.round(by - 6)); ctx.lineTo(Math.round(q.B.x + 6), Math.round(by - 6)); ctx.stroke();
  }
  // chimney: position and presence vary
  if (v % 5 !== 4) {
    const tpos = 0.28 + (v % 4) * 0.13;
    const cx = top.Tp.x + (top.Rp.x - top.Tp.x) * tpos, cy = top.Tp.y + (top.Rp.y - top.Tp.y) * tpos - wallH - roofH * 0.35;
    ctx.fillStyle = v % 3 === 0 ? '#8a6a55' : '#7b5a45'; ctx.fillRect(Math.round(cx), Math.round(cy - 9), 5, 10);
    ctx.fillStyle = '#4a3426'; ctx.fillRect(Math.round(cx - 0.5), Math.round(cy - 11), 6, 2);
  }
  // porch step
  polygon(ctx, [pt(q.B.x - 5, q.B.y + 1), pt(q.B.x + 5, q.B.y + 1), pt(q.B.x + 6, q.B.y + 3.5), pt(q.B.x - 4, q.B.y + 3.5)], '#c4b696', OUTLINE, 1);
  return { height: wallH + roofH + 12, smoke: [] };
}

const APT_STYLES = [
  { left: '#d2b98e', right: '#a98f68', roof: '#6f5d45', trim: '#8c6a48', win: '#c9e9ff' },
  { left: '#c98b78', right: '#9f695a', roof: '#5d4038', trim: '#7d5447', win: '#ffe7b0' },
  { left: '#b7b6b0', right: '#8d8c86', roof: '#575650', trim: '#6e6d68', win: '#c2e5ff' },
  { left: '#d5c59a', right: '#ab9c77', roof: '#695d48', trim: '#8d7c5b', win: '#d5efff' },
];

function drawApartment(ctx, G, b) {
  const st = styleFor('apartment', b.variant);
  const v = st.variant;
  const lvl = Math.max(2, b.level || 2);
  const floors = Math.max(2, 2 + (v % 4) + Math.max(0, lvl - 2));
  const H = 18 + (floors - 2) * 6;
  const k = 0.66 + (v % 3) * 0.03, dy = G.halfH * 0.10;
  const q = insetBase(G, k, dy);
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  // roof treatment: parapet; some have an extra storey, penthouse or roof tank
  polygon(ctx, [top.Tp, top.Rp, top.Bp, top.Lp], st.roof, OUTLINE, 1);
  if (st.roofStyle === 3) {
    const q2 = insetBase(G, 0.42, dy - H);
    const top2 = extrude(ctx, q2.T, q2.R, q2.B, q2.L, 7, shade(st.left, 0.05), shade(st.right, 0.05), st.roof, OUTLINE);
    ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Tp.x - 5), Math.round(top2.Tp.y - 2), 10, 3);
  }
  // facade windows + balconies or plain lintels
  const rows = floors, rowH = 6.2, paneH = 3.5;
  const cols = 2 + (v % 2);
  panes(ctx, q.L, q.B, rows, cols, 3, rowH, paneH, st.win, st.trim);
  panes(ctx, q.B, q.R, rows, cols, 3, rowH, paneH, shade(st.win, -0.06), st.trim);
  if (st.hasBalcony) {
    for (let r = 0; r < rows; r++) {
      const y = 3 + r * rowH;
      const cA = v % 3 === 0 ? 0.12 : 0.36, cB = v % 3 === 0 ? 0.40 : 0.66;
      wallPanel(ctx, q.L, q.B, cA, cB, y + 0.8, y - 0.8, shade(st.left, -0.20), OUTLINE);
      wallPanel(ctx, q.B, q.R, cA, cB, y + 0.8, y - 0.8, shade(st.right, -0.16), OUTLINE);
    }
  } else {
    // horizontal string courses
    ctx.strokeStyle = st.trim; ctx.lineWidth = 1;
    for (let r = 1; r < rows; r++) { const y = 3 + r * rowH - 2; ctx.beginPath(); ctx.moveTo(q.L.x, q.L.y - y); ctx.lineTo(q.B.x, q.B.y - y); ctx.lineTo(q.R.x, q.R.y - y); ctx.stroke(); }
  }
  // entrance + canopy
  const doorT = v % 2 ? 0.08 : 0.68;
  wallPanel(ctx, q.B, q.R, doorT, doorT + 0.22, 1, 7, st.door, '#241a12');
  const cT = doorT - 0.02;
  polygon(ctx, [pt(q.B.x + (q.R.x - q.B.x) * cT, q.B.y + (q.R.y - q.B.y) * cT - 9),
    pt(q.B.x + (q.R.x - q.B.x) * (cT + 0.28), q.B.y + (q.R.y - q.B.y) * (cT + 0.28) - 9),
    pt(q.B.x + (q.R.x - q.B.x) * (cT + 0.28) + 2, q.B.y + (q.R.y - q.B.y) * (cT + 0.28) - 6),
    pt(q.B.x + (q.R.x - q.B.x) * cT + 2, q.B.y + (q.R.y - q.B.y) * cT - 6)], st.awn, OUTLINE, 1);
  // rooftop details
  if (st.hasTank) tank(ctx, top.Bp.x * 0.2 - 2, top.Bp.y * 0.16 - 4, 12, 12, '#b8a27e', st.band);
  ctx.fillStyle = '#55534e'; ctx.fillRect(Math.round(top.Tp.x - 9), Math.round(top.Tp.y * 0.5 - 2), 8, 5);
  if (st.hasSolar) polygon(ctx, [pt(top.Rp.x * 0.3, top.Rp.y * 0.3), pt(top.Rp.x * 0.55, top.Rp.y * 0.55), pt(top.Rp.x * 0.55 + 8, top.Rp.y * 0.55 - 5), pt(top.Rp.x * 0.3 + 8, top.Rp.y * 0.3 - 5)], '#234a91', '#0d2148', 1);
  if (st.hasSign) { ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top.Lp.x * 0.5), Math.round(top.Lp.y * 0.5 - 6), 3, 8); ctx.fillRect(Math.round(top.Lp.x * 0.5) - 2, Math.round(top.Lp.y * 0.5 - 9), 7, 4); }
  return { height: H + 24, smoke: [] };
}

const SHOP_STYLES = [
  { left: '#e0c9a0', right: '#b59e76', roof: '#6d4a32', awn: '#c0392b', awn2: '#f3ead2', sign: '#f2c14e', win: '#c9e9ff' },
  { left: '#bfd3df', right: '#94a9b6', roof: '#3d5462', awn: '#2f66cf', awn2: '#f3ead2', sign: '#e85d4a', win: '#e1f2ff' },
  { left: '#d9cda9', right: '#ae9f7c', roof: '#5c533d', awn: '#3c9b4a', awn2: '#f3ead2', sign: '#f2c14e', win: '#ffe8b5' },
  { left: '#e5d2c1', right: '#b9a390', roof: '#6e5146', awn: '#d0662c', awn2: '#f8e9c9', sign: '#3f6fd4', win: '#c9e9ff' },
];

function drawShop(ctx, G, b) {
  const st = styleFor('shop', b.variant);
  const v = st.variant;
  const upstairs = v % 5 === 0 || (st.twoStory && v % 2 === 0);
  const H = upstairs ? 23 : 14 + (v % 2);
  const k = 0.68 + (v % 3) * 0.02, dy = G.halfH * 0.12;
  const q = insetBase(G, k, dy);
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  // upper-storey windows for two-storey main-street shops
  const rows = upstairs ? 2 : 1;
  panes(ctx, q.L, q.B, rows, 3, 2.5, upstairs ? 9 : 7, 5.5, st.win, st.roof);
  panes(ctx, q.B, q.R, rows, 2, 2.5, upstairs ? 9 : 7, 5.5, shade(st.win, -0.05), st.roof);
  // striped or solid awning
  const awnTop = upstairs ? 11.5 : 8.2;
  const solid = v % 3 === 1;
  for (let c = 0; c < 3; c++) {
    const c0 = c / 3, c1 = (c + 1) / 3;
    wallPanel(ctx, q.L, q.B, c0 + 0.015, c1 - 0.015, awnTop, awnTop + 2.4, solid ? st.awn : (c % 2 ? st.awn2 : st.awn), OUTLINE);
  }
  for (let c = 0; c < 2; c++) {
    const c0 = c / 2, c1 = (c + 1) / 2;
    wallPanel(ctx, q.B, q.R, c0 + 0.015, c1 - 0.015, awnTop, awnTop + 2.4, solid ? st.awn : (c % 2 ? st.awn : st.awn2), OUTLINE);
  }
  // door
  const doorSide = v % 2;
  wallPanel(ctx, q.B, q.R, doorSide ? 0.66 : 0.08, doorSide ? 0.90 : 0.32, 0.8, 7.0, st.door, '#1e140d');
  // rooftop sign
  if (st.hasSign) {
    const wide = 22 + (v % 3) * 3;
    const sx = top.Bp.x * 0.2, sy = top.Tp.y;
    ctx.fillStyle = '#3a2a1c'; ctx.fillRect(Math.round(sx - wide / 2 + 1), Math.round(sy - 8), 2, 10); ctx.fillRect(Math.round(sx + wide / 2 - 3), Math.round(sy - 8), 2, 10);
    ctx.fillStyle = st.sign; ctx.fillRect(Math.round(sx - wide / 2), Math.round(sy - 15), wide, 8);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(sx - wide / 2) + 0.5, Math.round(sy - 15) + 0.5, wide - 1, 7);
    ctx.fillStyle = '#2b2418';
    if (v % 2 === 0) { ctx.fillRect(Math.round(sx - wide / 2 + 4), Math.round(sy - 12), wide - 8, 2); }
    else { ctx.fillRect(Math.round(sx - wide / 2 + 4), Math.round(sy - 12), 6, 2); ctx.fillRect(Math.round(sx + 1), Math.round(sy - 12), 6, 2); }
  }
  // roof AC / tank / vents
  ctx.fillStyle = '#67655f'; ctx.fillRect(Math.round(top.Rp.x * 0.30 - 6), Math.round(top.Rp.y * 0.5 - 2), 8, 5);
  if (st.hasTank) tank(ctx, top.Lp.x * 0.35, top.Lp.y * 0.35 - 1, 11, 10, '#cfc6b0', st.band);
  if (st.hasFlags) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(top.Tp.x + 10, top.Tp.y); ctx.lineTo(top.Tp.x + 10, top.Tp.y - 12); ctx.stroke(); ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top.Tp.x + 10), Math.round(top.Tp.y - 12), 7, 4); }
  // sidewalk flower stand or cafe umbrella
  if (st.hasFlowers) {
    ctx.fillStyle = st.awn; ctx.fillRect(Math.round(q.B.x - 18), Math.round(q.B.y + 1), 10, 3);
    const fc = ['#e58aa5', '#f2c14e', '#e2634b'];
    for (let i = 0; i < 3; i++) { ctx.fillStyle = fc[(v + i) % 3]; ctx.fillRect(Math.round(q.B.x - 17 + i * 3), Math.round(q.B.y - 1), 2, 2); }
  }
  if (st.hasCafe) {
    const ux = Math.round(G.B.x * 0.45 + 10), uy = Math.round(G.B.y * 0.45 + 2);
    ctx.fillStyle = st.awn; ctx.beginPath(); ctx.moveTo(ux - 7, uy - 4); ctx.lineTo(ux, uy - 9); ctx.lineTo(ux + 7, uy - 4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.stroke();
    ctx.fillStyle = '#5a4a3a'; ctx.fillRect(ux, uy - 4, 1, 5); ctx.fillStyle = st.awn2; ctx.fillRect(ux - 3, uy, 7, 2);
  }
  return { height: H + 18, smoke: [] };
}

const OFFICE_STYLES = [
  { left: '#6b8ea8', right: '#48687e', roof: '#2e4658', pier: '#d9d6c8', win: '#9fd6f2', accent: '#e8c55a' },
  { left: '#8b8f9b', right: '#666a76', roof: '#3e414b', pier: '#e1ddd0', win: '#bfe8ff', accent: '#d96b4a' },
  { left: '#b09a7c', right: '#857157', roof: '#554635', pier: '#eadfc8', win: '#ffe6a8', accent: '#4a78c2' },
  { left: '#7d8a6e', right: '#5b6850', roof: '#394431', pier: '#e2dec8', win: '#c9f0e0', accent: '#f2c14e' },
];

function drawOffice(ctx, G, b) {
  const st = styleFor('office', b.variant);
  const v = st.variant;
  const lvl = Math.max(2, b.level || 2);
  const floors = Math.max(3, 3 + (v % 5) + Math.max(0, lvl - 2));
  const H = 18 + floors * 5.2;
  const k = 0.62 + (v % 3) * 0.02, dy = G.halfH * 0.06;
  const q = insetBase(G, k, dy);
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  const cols = 2 + (v % 3 === 0 ? 1 : 0);
  panes(ctx, q.L, q.B, floors, cols + 1, 3, H * 0.18, H * 0.12, st.win, st.pier);
  panes(ctx, q.B, q.R, floors, cols + 1, 3, H * 0.18, H * 0.12, shade(st.win, -0.06), st.pier);
  // corner pilaster stripes on some variants
  if (v % 3 === 1) {
    ctx.strokeStyle = st.pier; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(q.B.x, q.B.y - 1); ctx.lineTo(q.B.x, q.B.y - H + 1); ctx.stroke();
  }
  // ground floor entrance side alternates
  if (v % 2 === 0) { wallPanel(ctx, q.B, q.R, 0.08, 0.32, 1, 7, '#26323c', '#131b22'); wallPanel(ctx, q.L, q.B, 0.08, 0.30, 1, 7, '#2f3d48', '#131b22'); }
  else { wallPanel(ctx, q.L, q.B, 0.68, 0.92, 1, 7, '#26323c', '#131b22'); wallPanel(ctx, q.B, q.R, 0.66, 0.90, 1, 7, '#2f3d48', '#131b22'); }
  // stepped penthouse with one of four crowns
  const q2 = insetBase(G, 0.44, dy - H);
  const top2 = extrude(ctx, q2.T, q2.R, q2.B, q2.L, 7, shade(st.left, 0.04), shade(st.right, 0.04), st.roof, OUTLINE);
  if (st.roofStyle === 1) {
    roofPyramid(ctx, top2.Tp, top2.Rp, top2.Bp, top2.Lp, 11 + (v % 3) * 2, st.accent);
  } else if (st.roofStyle === 2) {
    // rooftop sign on a frame
    ctx.fillStyle = st.roofDark; ctx.fillRect(Math.round(top2.Tp.x - 1), Math.round(top2.Tp.y - 15), 2, 16); ctx.fillRect(Math.round(top2.Tp.x + 17), Math.round(top2.Tp.y - 15), 2, 16);
    ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Tp.x - 3), Math.round(top2.Tp.y - 20), 24, 8);
    ctx.fillStyle = '#2b2418'; ctx.fillRect(Math.round(top2.Tp.x + 2), Math.round(top2.Tp.y - 17), 14, 2);
  } else if (st.roofStyle === 3) {
    // twin spires + helipad tint
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
    for (const ox of [-10, 14]) { ctx.beginPath(); ctx.moveTo(top2.Tp.x + ox, top2.Tp.y + 2); ctx.lineTo(top2.Tp.x + ox, top2.Tp.y - 17 - (v % 3) * 3); ctx.stroke(); }
    ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Tp.x - 12), Math.round(top2.Tp.y - 19 - (v % 3) * 3), 4, 4); ctx.fillRect(Math.round(top2.Tp.x + 12), Math.round(top2.Tp.y - 19 - (v % 3) * 3), 4, 4);
  } else {
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(top2.Bp.x * 0.15, top2.Bp.y * 0.3 - 6); ctx.lineTo(top2.Bp.x * 0.15, top2.Bp.y * 0.3 - 26); ctx.stroke();
    ctx.fillStyle = v % 2 ? '#c0392b' : st.accent; ctx.fillRect(Math.round(top2.Bp.x * 0.15 - 2), Math.round(top2.Bp.y * 0.3 - 27), 4, 4);
  }
  ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Tp.x - 6), Math.round(top2.Tp.y - 2), 12, 2);
  ctx.fillStyle = '#55534f'; ctx.fillRect(Math.round(top2.Lp.x * 0.2 + 3), Math.round(top2.Lp.y * 0.5 - 2), 8, 4);
  if (st.hasSolar) polygon(ctx, [pt(top.Lp.x * 0.3, top.Lp.y * 0.3), pt(top.Lp.x * 0.55, top.Lp.y * 0.55), pt(top.Lp.x * 0.55 + 9, top.Lp.y * 0.55 - 5), pt(top.Lp.x * 0.3 + 9, top.Lp.y * 0.3 - 5)], '#234a91', '#0d2148', 1);
  return { height: H + 30, smoke: [] };
}

const FACTORY_STYLES = [
  { left: '#9a6a4f', right: '#744b37', roof: '#5c4a3f', win: '#ffe1a1', door: '#3c2a20', stack: '#8c8981', band: '#9d3528' },
  { left: '#8f8a7c', right: '#69645a', roof: '#4d4a44', win: '#ffdf9a', door: '#2f2c27', stack: '#7a7770', band: '#3b6fb8' },
  { left: '#a3845d', right: '#7d6343', roof: '#5a4a36', win: '#ffe8b0', door: '#3a2a19', stack: '#928e84', band: '#c7682e' },
];

function drawFactory(ctx, G, b, large = false) {
  const st = styleFor(large ? 'factory-large' : 'factory', b.variant);
  const v = st.variant;
  const H = large ? 17 + (v % 3) * 2 : 12 + (v % 2) * 2;
  const k = large ? 0.74 : 0.70, dy = G.halfH * 0.10;
  const q = insetBase(G, k, dy);
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  // sawtooth roof ridges: common on large factories, occasional on light industry
  if (large || st.hasSawtooth) {
    const ridges = large ? 2 + (v % 2) : 2;
    const baseY = top.Tp.y + 6;
    for (let r = 0; r < ridges; r++) {
      const x = (r - (ridges - 1) / 2) * 13;
      polygon(ctx, [pt(x - 9, baseY + 5), pt(x, baseY - 6), pt(x + 4, baseY + 1), pt(x - 6, baseY + 11)], shade(st.roof, 0.28), OUTLINE, 1);
      polygon(ctx, [pt(x, baseY - 6), pt(x + 11, baseY - 1), pt(x + 11, baseY + 7), pt(x + 4, baseY + 1)], shade(st.roof, 0.10), OUTLINE, 1);
    }
  }
  // brick / corrugated banding
  if (v % 3 === 0) {
    ctx.strokeStyle = shade(st.left, -0.12); ctx.lineWidth = 1;
    for (let yy = 3; yy < H; yy += 5) { ctx.beginPath(); ctx.moveTo(q.L.x, q.L.y - yy); ctx.lineTo(q.B.x, q.B.y - yy); ctx.stroke(); }
  }
  panes(ctx, q.L, q.B, 1, 3, 4, 7, 4, st.win, st.door);
  panes(ctx, q.B, q.R, 1, 2, 4, 7, 4, shade(st.win, -0.05), st.door);
  const doorT = v % 2 ? 0.62 : 0.08;
  wallPanel(ctx, q.B, q.R, doorT, doorT + 0.26, 0.8, 9.5, st.door, '#1c130d');
  ctx.fillStyle = st.trim;
  for (let yy = 2; yy < 9; yy += 2) ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * (doorT + 0.01)), Math.round(q.B.y + (q.R.y - q.B.y) * (doorT + 0.01) - yy), 10, 1);
  // loading dock canopy on some variants
  if (st.hasAnnex) {
    ctx.fillStyle = st.roofDark; ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.04), Math.round(q.B.y + (q.R.y - q.B.y) * 0.04 - 11), 17, 2);
    ctx.fillStyle = '#5a5144'; ctx.fillRect(Math.round(q.B.x + (q.R.x - q.B.x) * 0.04) + 1, Math.round(q.B.y + (q.R.y - q.B.y) * 0.04 - 9), 2, 8);
  }
  // stacks: one or two, varying height and side
  const side = v % 2 === 0;
  const sx = side ? top.Rp.x * 0.52 : top.Lp.x * 0.52, sy = side ? top.Rp.y * 0.48 : top.Lp.y * 0.48;
  const sh = (large ? 42 : 32) + (v % 4) * 4;
  stack(ctx, sx, sy, 10 + (v % 3), sh, st.stack, st.band);
  const smoke = [{ dx: sx, dy: sy - sh - 2 }];
  if (st.hasTwinStack) {
    const sx2 = side ? top.Rp.x * 0.78 : top.Lp.x * 0.82, sy2 = side ? top.Rp.y * 0.72 : top.Lp.y * 0.76;
    const sh2 = sh * 0.72;
    stack(ctx, sx2, sy2, 8, sh2, shade(st.stack, -0.04), st.band);
    smoke.push({ dx: sx2, dy: sy2 - sh2 - 2 });
  }
  // storage tank / water tank / vent
  if (v % 3 === 1 || large) tank(ctx, top.Lp.x * 0.34, top.Lp.y * 0.34 + 8, 13, 14, '#d9d1bd', st.band);
  if (st.hasAnnex) {
    const axx = top.Tp.x * 0.18 - 8, ayy = top.Tp.y * 0.2 + 2;
    ctx.fillStyle = shade(st.left, 0.05); ctx.fillRect(Math.round(axx), Math.round(ayy - 8), 12, 10);
    ctx.strokeStyle = OUTLINE; ctx.strokeRect(Math.round(axx) + 0.5, Math.round(ayy - 8) + 0.5, 11, 9);
    ctx.fillStyle = st.win; ctx.fillRect(Math.round(axx + 3), Math.round(ayy - 5), 5, 3);
    ctx.fillStyle = st.roofDark; ctx.fillRect(Math.round(axx - 1), Math.round(ayy - 10), 14, 2);
  }
  ctx.fillStyle = '#4d4a44'; ctx.fillRect(Math.round(top.Bp.x * 0.32), Math.round(top.Bp.y * 0.28 - 7), 4, 8);
  return { height: H + sh + 14, smoke };
}

// Dedicated 2x2 dense-block sprites (apartments, offices, factory complex).
function drawApartmentBlock(ctx, G, b) {
  const st = styleFor('apartment-block', b.variant);
  const v = st.variant;
  const k = 0.76, dy = G.halfH * 0.10;
  const q = insetBase(G, k, dy);
  const H = 34 + (v % 3) * 4;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  // stepped roof storey
  const q2 = insetBase(G, 0.52, dy - H);
  const top2 = extrude(ctx, q2.T, q2.R, q2.B, q2.L, 8, shade(st.left, 0.03), shade(st.right, 0.03), st.roof, OUTLINE);
  // facade windows with balcony ledges
  const rows = 4 + (v % 3), rowH = 6.0, paneH = 3.6, cols = 4 + (v % 2);
  panes(ctx, q.L, q.B, rows, cols, 4, rowH, paneH, st.win, st.trim);
  panes(ctx, q.B, q.R, rows, cols, 4, rowH, paneH, shade(st.win, -0.06), st.trim);
  if (st.hasBalcony) {
    for (let r = 0; r < rows; r++) {
      const y = 4 + r * rowH;
      const colsB = v % 3 === 0 ? [[0.12, 0.30], [0.42, 0.60], [0.72, 0.90]] : [[0.08, 0.26], [0.58, 0.76]];
      for (const [c0, c1] of colsB) {
        wallPanel(ctx, q.L, q.B, c0, c1, y + 0.7, y - 0.7, shade(st.left, -0.22), OUTLINE);
        wallPanel(ctx, q.B, q.R, c0, c1, y + 0.7, y - 0.7, shade(st.right, -0.17), OUTLINE);
      }
    }
  }
  // central entrance and canopy
  wallPanel(ctx, q.B, q.R, 0.40, 0.60, 0.8, 8.5, st.door, '#1c120b');
  polygon(ctx, [pt(q.B.x + (q.R.x - q.B.x) * 0.34, q.B.y + (q.R.y - q.B.y) * 0.34 - 9),
    pt(q.B.x + (q.R.x - q.B.x) * 0.66, q.B.y + (q.R.y - q.B.y) * 0.66 - 9),
    pt(q.B.x + (q.R.x - q.B.x) * 0.70 + 3, q.B.y + (q.R.y - q.B.y) * 0.70 - 6),
    pt(q.B.x + (q.R.x - q.B.x) * 0.30 + 3, q.B.y + (q.R.y - q.B.y) * 0.30 - 6)], st.awn, OUTLINE, 1);
  // corner tower / penthouse
  if (st.hasTower) {
    const tw = insetBase(G, 0.24, dy - H - 9);
    const tp = extrude(ctx, tw.T, tw.R, tw.B, tw.L, 9, shade(st.left, 0.06), shade(st.right, 0.04), st.roof, OUTLINE);
    if (st.roofStyle === 1) roofPyramid(ctx, tp.Tp, tp.Rp, tp.Bp, tp.Lp, 8, st.accent);
    else { ctx.fillStyle = st.accent; ctx.fillRect(Math.round(tp.Tp.x - 8), Math.round(tp.Tp.y - 3), 16, 4); }
  }
  // rooftop pool or garden
  if (st.hasPool) {
    polygon(ctx, [pt(top2.Lp.x * 0.18, top2.Lp.y * 0.18 + 2), pt(top2.Bp.x * 0.18 - 4, top2.Bp.y * 0.18 + 2), pt(top2.Bp.x * 0.18 + 8, top2.Bp.y * 0.18 - 2), pt(top2.Lp.x * 0.18 + 12, top2.Lp.y * 0.18 - 2)], '#59b7e8', '#1d5b7a', 1);
  }
  if (st.hasGarden) {
    ctx.fillStyle = '#3f7a3a'; ctx.fillRect(Math.round(top2.Rp.x * 0.16), Math.round(top2.Rp.y * 0.2 - 2), 15, 5);
    ctx.fillStyle = st.awn; ctx.fillRect(Math.round(top2.Rp.x * 0.16) + 3, Math.round(top2.Rp.y * 0.2 - 3), 3, 2); ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Rp.x * 0.16) + 9, Math.round(top2.Rp.y * 0.2 - 3), 3, 2);
  }
  // rooftop tank, vents, sign
  if (st.hasTank) tank(ctx, top2.Bp.x * 0.35, top2.Bp.y * 0.35, 15, 15, '#c4b08a', st.band);
  ctx.fillStyle = '#575550'; ctx.fillRect(Math.round(top2.Tp.x - 10), Math.round(top2.Tp.y * 0.4 - 3), 12, 6);
  if (st.hasSign) { ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top2.Lp.x * 0.35), Math.round(top2.Lp.y * 0.35 - 4), 18, 3); ctx.fillStyle = '#2b2418'; ctx.fillRect(Math.round(top2.Lp.x * 0.35) + 3, Math.round(top2.Lp.y * 0.35 - 3), 12, 1); }
  if (st.hasFlags) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(top2.Tp.x + 12, top2.Tp.y - 2); ctx.lineTo(top2.Tp.x + 12, top2.Tp.y - 14); ctx.stroke(); ctx.fillStyle = st.awn; ctx.fillRect(Math.round(top2.Tp.x + 12), Math.round(top2.Tp.y - 14), 7, 4); }
  return { height: H + 24, smoke: [] };
}

function drawOfficeBlock(ctx, G, b) {
  const st = styleFor('office-block', b.variant);
  const v = st.variant;
  const k = 0.72, dy = G.halfH * 0.07;
  const q = insetBase(G, k, dy);
  const H = 40 + (v % 4) * 4;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  const rows = 5 + (v % 3), cols = 4 + (v % 2), rowH = 6.0, paneH = 3.6;
  panes(ctx, q.L, q.B, rows, cols, 4, rowH, paneH, st.win, st.pier);
  panes(ctx, q.B, q.R, rows, cols, 4, rowH, paneH, shade(st.win, -0.06), st.pier);
  // vertical glass atrium on some variants
  if (v % 3 === 0) wallPanel(ctx, q.L, q.B, 0.42, 0.58, H - 4, 3, st.awn, OUTLINE);
  // entrance podium
  wallPanel(ctx, q.B, q.R, 0.34, 0.66, 0.8, 8.5, '#24313b', '#111a20');
  wallPanel(ctx, q.L, q.B, 0.34, 0.66, 0.8, 8.5, '#2c3c48', '#111a20');
  if (st.hasFlags) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; for (const ox of [-12, 12]) { ctx.beginPath(); ctx.moveTo(q.B.x + ox, q.B.y + 2); ctx.lineTo(q.B.x + ox, q.B.y - 14); ctx.stroke(); } ctx.fillStyle = st.awn; ctx.fillRect(Math.round(q.B.x - 12), Math.round(q.B.y - 14), 6, 4); ctx.fillStyle = st.accent; ctx.fillRect(Math.round(q.B.x + 12), Math.round(q.B.y - 14), 6, 4); }
  // upper setback tower
  const q2 = insetBase(G, 0.48, dy - H);
  const top2 = extrude(ctx, q2.T, q2.R, q2.B, q2.L, 14, shade(st.left, 0.02), shade(st.right, 0.02), st.roof, OUTLINE);
  panes(ctx, q2.L, q2.B, 2, 3, 3, 5.5, 3.2, st.win, st.pier);
  panes(ctx, q2.B, q2.R, 2, 3, 3, 5.5, 3.2, shade(st.win, -0.05), st.pier);
  // crown variants
  const q3 = insetBase(G, 0.28, dy - H - 14);
  if (st.roofStyle === 1) {
    const top3 = extrude(ctx, q3.T, q3.R, q3.B, q3.L, 5, st.accent, shade(st.accent, -0.18), st.roof, OUTLINE);
    roofPyramid(ctx, top3.Tp, top3.Rp, top3.Bp, top3.Lp, 12, st.awn);
  } else if (st.roofStyle === 2) {
    const top3 = extrude(ctx, q3.T, q3.R, q3.B, q3.L, 6, st.left, st.right, st.roof, OUTLINE);
    ctx.fillStyle = st.accent; ctx.fillRect(Math.round(top3.Tp.x - 1), Math.round(top3.Tp.y - 14), 2, 15); ctx.fillRect(Math.round(top3.Tp.x + 17), Math.round(top3.Tp.y - 14), 2, 15);
    ctx.fillStyle = st.awn; ctx.fillRect(Math.round(top3.Tp.x - 3), Math.round(top3.Tp.y - 20), 24, 9);
    ctx.fillStyle = '#2b2418'; ctx.fillRect(Math.round(top3.Tp.x + 2), Math.round(top3.Tp.y - 16), 14, 2);
  } else if (st.roofStyle === 3) {
    const top3 = extrude(ctx, q3.T, q3.R, q3.B, q3.L, 5, st.left, st.right, st.roof, OUTLINE);
    ctx.fillStyle = '#4d5f55'; ctx.beginPath(); ctx.ellipse(top3.Tp.x, top3.Tp.y + 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#e8e2d0'; ctx.fillRect(Math.round(top3.Tp.x - 3), Math.round(top3.Tp.y), 2, 4); ctx.fillRect(Math.round(top3.Tp.x + 1), Math.round(top3.Tp.y), 2, 4);
    ctx.fillStyle = '#e8e2d0'; ctx.fillRect(Math.round(top3.Tp.x - 2), Math.round(top3.Tp.y), 5, 1);
  } else {
    const top3 = extrude(ctx, q3.T, q3.R, q3.B, q3.L, 6, st.accent, shade(st.accent, -0.18), st.roof, OUTLINE);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(top3.Tp.x * 0.2, top3.Tp.y * 0.2 - 3); ctx.lineTo(top3.Tp.x * 0.2, top3.Tp.y * 0.2 - 27); ctx.stroke();
    ctx.fillStyle = v % 2 ? '#c0392b' : st.awn; ctx.fillRect(Math.round(top3.Tp.x * 0.2 - 3), Math.round(top3.Tp.y * 0.2 - 30), 5, 5);
  }
  // plaza planter
  ctx.fillStyle = '#3f7a3a'; ctx.fillRect(Math.round(G.B.x * 0.14 - 4), Math.round(G.B.y * 0.14 - 2), 10, 7);
  return { height: H + 34, smoke: [] };
}

function drawFactoryComplex(ctx, G, b) {
  const st = styleFor('factory-complex', b.variant);
  const v = st.variant;
  const k = 0.78, dy = G.halfH * 0.10;
  const q = insetBase(G, k, dy);
  const H = 21 + (v % 3) * 2;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, st.left, st.right, st.roof, OUTLINE);
  // sawtooth roofs across the hall
  const ridges = st.hasSawtooth ? 3 : 2;
  for (let r = 0; r < ridges; r++) {
    const x = -34 + r * 24, y = -10 + r * 5;
    polygon(ctx, [pt(x - 10, y + 8), pt(x + 2, y - 8), pt(x + 5, y + 2), pt(x - 7, y + 18)], shade(st.roof, 0.28), OUTLINE, 1);
    polygon(ctx, [pt(x + 2, y - 8), pt(x + 16, y - 1), pt(x + 16, y + 11), pt(x + 5, y + 2)], shade(st.roof, 0.10), OUTLINE, 1);
  }
  const rows = 2, cols = 4 + (v % 2);
  panes(ctx, q.L, q.B, rows, cols + 1, 4, 7.5, 4, st.win, st.door);
  panes(ctx, q.B, q.R, rows, cols, 4, 7.5, 4, shade(st.win, -0.05), st.door);
  // loading doors: one or two
  wallPanel(ctx, q.B, q.R, 0.08, 0.28, 0.8, 11, st.door, '#1c130d');
  if (v % 2 === 0) wallPanel(ctx, q.B, q.R, 0.66, 0.86, 0.8, 11, st.door, '#1c130d');
  else wallPanel(ctx, q.L, q.B, 0.1, 0.28, 0.8, 11, shade(st.door, 0.08), '#1c130d');
  // stacks: vary count, height and placement
  const sxA = top.Rp.x * (st.hasTwinStack ? 0.48 : 0.58), syA = top.Rp.y * (st.hasTwinStack ? 0.48 : 0.58);
  const shA = 46 + (v % 4) * 3;
  stack(ctx, sxA, syA, 13, shA, st.stack, st.band);
  const smoke = [{ dx: sxA, dy: syA - shA - 2 }];
  if (st.hasTwinStack) {
    const sxB = top.Rp.x * 0.74, syB = top.Rp.y * 0.74, shB = 34 + (v % 3) * 4;
    stack(ctx, sxB, syB, 10, shB, shade(st.stack, -0.04), st.band);
    smoke.push({ dx: sxB, dy: syB - shB - 2 });
  }
  // storage tank farm
  const tanks = 1 + (v % 3);
  for (let i = 0; i < tanks; i++) tank(ctx, top.Lp.x * (0.28 + i * 0.2), top.Lp.y * (0.28 + i * 0.2) + 10, 18 - i * 2, 18 - i * 2, i % 2 ? '#d2c9b3' : '#ddd5c0', st.band);
  // admin annex / gatehouse
  if (st.hasAdmin) {
    const axx = top.Tp.x * 0.26 - 14, ayy = top.Tp.y * 0.3 + 6;
    ctx.fillStyle = shade(st.left, 0.10); ctx.fillRect(Math.round(axx), Math.round(ayy - 14), 18, 16);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(axx) + 0.5, Math.round(ayy - 14) + 0.5, 17, 15);
    ctx.fillStyle = shade(st.roof, 0.1); ctx.fillRect(Math.round(axx - 1), Math.round(ayy - 17), 20, 3);
    ctx.fillStyle = st.win; ctx.fillRect(Math.round(axx + 3), Math.round(ayy - 10), 4, 4); ctx.fillRect(Math.round(axx + 10), Math.round(ayy - 10), 4, 4);
  }
  // rail siding / pallet yard
  ctx.fillStyle = '#6b4a32'; for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(G.B.x * 0.55 + i * 7), Math.round(G.B.y * 0.55 - 2), 5, 4);
  if (st.hasFlags) { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(top.Lp.x * 0.2, top.Lp.y * 0.2); ctx.lineTo(top.Lp.x * 0.2, top.Lp.y * 0.2 - 14); ctx.stroke(); ctx.fillStyle = st.awn; ctx.fillRect(Math.round(top.Lp.x * 0.2), Math.round(top.Lp.y * 0.2 - 14), 7, 4); }
  return { height: H + 56, smoke };
}


// Civic service sprites: police, fire, school, hospital, park and stadium.
function drawPolice(ctx, G, b) {
  plinth(ctx, G, '#a8a598');
  const q = insetBase(G, 0.72, G.halfH * 0.08);
  const H = 27;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#6f8cc9', '#4f6da6', '#2f467c', OUTLINE);
  panes(ctx, q.L, q.B, 2, 4, 5, 7.5, 4, '#d9ecff', '#e9e5d8');
  panes(ctx, q.B, q.R, 2, 4, 5, 7.5, 4, '#c9e2fb', '#e9e5d8');
  wallPanel(ctx, q.B, q.R, 0.38, 0.62, 0.8, 8.5, '#24345a', '#101724');
  // badge star on roof
  const sx = top.Bp.x * 0.2, sy = top.Bp.y;
  ctx.fillStyle = '#f2c14e'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? 4.5 : 9.5; const px = sx + Math.cos(a) * rr, py = top.Tp.y - 12 + Math.sin(a) * rr; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#1e3e7d'; ctx.fillRect(Math.round(sx - 7), Math.round(top.Tp.y - 8), 14, 7);
  ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(sx - 4), Math.round(top.Tp.y - 5.5), 8, 2);
  // flagpole
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(top.Lp.x * 0.35, top.Lp.y * 0.35 - 2); ctx.lineTo(top.Lp.x * 0.35, top.Lp.y * 0.35 - 28); ctx.stroke();
  ctx.fillStyle = '#2f66cf'; ctx.fillRect(Math.round(top.Lp.x * 0.35), Math.round(top.Lp.y * 0.35 - 28), 11, 7);
  return { height: H + 22, smoke: [] };
}

function drawFire(ctx, G, b) {
  plinth(ctx, G, '#a8a598');
  const q = insetBase(G, 0.76, G.halfH * 0.10);
  const H = 23;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#c65b4d', '#9c3f34', '#70291f', OUTLINE);
  // two garage bays on the right-front wall
  for (const [t0, t1] of [[0.08, 0.44], [0.56, 0.92]]) {
    wallPanel(ctx, q.B, q.R, t0, t1, 0.8, 13.5, '#2b211a', '#160f0b');
    wallPanel(ctx, q.B, q.R, t0 + 0.04, t1 - 0.04, 2.5, 12.5, '#8f2c22', '#3a1611');
    for (let yy = 4; yy < 12; yy += 2.4) {
      const y0 = yy / 1;
      const A = q.B, B = q.R;
      ctx.strokeStyle = 'rgba(255,220,190,0.35)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(A.x + (B.x - A.x) * (t0 + 0.05), A.y + (B.y - A.y) * (t0 + 0.05) - y0); ctx.lineTo(A.x + (B.x - A.x) * (t1 - 0.05), A.y + (B.y - A.y) * (t1 - 0.05) - y0); ctx.stroke();
    }
  }
  panes(ctx, q.L, q.B, 2, 3, 4, 7, 4, '#ffe9bd', '#e9d8be');
  // hose-drying tower
  const tx = top.Tp.x * 0.55, ty = top.Tp.y * 0.55 + 2;
  polygon(ctx, [pt(tx - 7, ty + 4), pt(tx + 5, ty + 10), pt(tx + 5, ty - 26), pt(tx - 7, ty - 32)], '#b65043', OUTLINE, 1);
  polygon(ctx, [pt(tx + 5, ty + 10), pt(tx + 12, ty + 6), pt(tx + 12, ty - 28), pt(tx + 5, ty - 26)], '#8f372d', OUTLINE, 1);
  polygon(ctx, [pt(tx - 8, ty - 32), pt(tx + 5, ty - 27), pt(tx + 13, ty - 30), pt(tx, ty - 36)], '#5a3d31', OUTLINE, 1);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(Math.round(top.Bp.x * 0.28 - 10), Math.round(top.Tp.y - 4), 20, 8);
  ctx.fillStyle = '#7d231b'; ctx.fillRect(Math.round(top.Bp.x * 0.28 - 7), Math.round(top.Tp.y - 1.5), 14, 2);
  return { height: H + 36, smoke: [] };
}

function drawSchool(ctx, G, b) {
  plinth(ctx, G, '#a8a598');
  const q = insetBase(G, 0.74, G.halfH * 0.09);
  const H = 21;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#d9bb7e', '#b0905e', '#7a5c35', OUTLINE);
  roofPyramid(ctx, top.Tp, top.Rp, top.Bp, top.Lp, 9, '#a54c35');
  panes(ctx, q.L, q.B, 2, 4, 4, 6.5, 4, '#d6eeff', '#f2e8cf');
  panes(ctx, q.B, q.R, 2, 4, 4, 6.5, 4, '#c4e2f8', '#f2e8cf');
  wallPanel(ctx, q.B, q.R, 0.40, 0.60, 0.8, 8, '#4c3320', '#24160b');
  // bell cupola
  const cx = top.Bp.x * 0.1, cy = top.Tp.y - 10;
  polygon(ctx, [pt(cx - 7, cy + 6), pt(cx + 7, cy + 6), pt(cx + 5, cy - 7), pt(cx - 5, cy - 7)], '#efe7d2', OUTLINE, 1);
  polygon(ctx, [pt(cx - 8, cy - 7), pt(cx, cy - 17), pt(cx + 8, cy - 7)], '#8e3327', OUTLINE, 1);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(Math.round(cx - 2), Math.round(cy - 4), 4, 4);
  // flag
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 12, top.Tp.y * 0.5 - 4); ctx.lineTo(cx + 12, cy - 22); ctx.stroke();
  ctx.fillStyle = '#c0392b'; ctx.fillRect(Math.round(cx + 12), Math.round(cy - 22), 12, 8);
  return { height: H + 26, smoke: [] };
}

function drawHospital(ctx, G, b) {
  plinth(ctx, G, '#a8a598');
  const q = insetBase(G, 0.74, G.halfH * 0.08);
  const H = 34;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#eeebe1', '#c6c3b8', '#8d8b82', OUTLINE);
  panes(ctx, q.L, q.B, 4, 4, 4, 7, 4, '#9fd9ff', '#dedbd0');
  panes(ctx, q.B, q.R, 4, 4, 4, 7, 4, '#8fcdf4', '#dedbd0');
  // ambulance canopy on right-front
  wallPanel(ctx, q.B, q.R, 0.32, 0.68, 0.8, 8.5, '#4c5157', '#1e2328');
  polygon(ctx, [pt(q.B.x + (q.R.x - q.B.x) * 0.28, q.B.y + (q.R.y - q.B.y) * 0.28 - 9), pt(q.B.x + (q.R.x - q.B.x) * 0.72, q.B.y + (q.R.y - q.B.y) * 0.72 - 9), pt(q.B.x + (q.R.x - q.B.x) * 0.76 + 3, q.B.y + (q.R.y - q.B.y) * 0.76 - 6), pt(q.B.x + (q.R.x - q.B.x) * 0.24 + 3, q.B.y + (q.R.y - q.B.y) * 0.24 - 6)], '#d8d6cd', OUTLINE, 1);
  // red cross roof sign
  const cx = top.Bp.x * 0.2, cy = top.Tp.y - 12;
  ctx.fillStyle = '#f6f2e8'; ctx.fillRect(Math.round(cx - 14), Math.round(cy - 11), 28, 22); ctx.strokeStyle = OUTLINE; ctx.strokeRect(Math.round(cx - 13.5), Math.round(cy - 10.5), 27, 21);
  ctx.fillStyle = '#c0392b'; ctx.fillRect(Math.round(cx - 4), Math.round(cy - 8), 8, 16); ctx.fillRect(Math.round(cx - 8), Math.round(cy - 4), 16, 8);
  // rooftop helipad hint
  ctx.fillStyle = '#6f6f6a'; ctx.fillRect(Math.round(top.Lp.x * 0.25), Math.round(top.Lp.y * 0.25 - 2), 13, 8);
  ctx.fillStyle = '#f5f2e6'; ctx.fillRect(Math.round(top.Lp.x * 0.25) + 2, Math.round(top.Lp.y * 0.25), 2, 4); ctx.fillRect(Math.round(top.Lp.x * 0.25) + 7, Math.round(top.Lp.y * 0.25), 2, 4); ctx.fillRect(Math.round(top.Lp.x * 0.25) + 4, Math.round(top.Lp.y * 0.25) + 1.5, 3, 1);
  return { height: H + 26, smoke: [] };
}

function drawPark(ctx, G) {
  // full-tile lawn with path, pond and clusters of trees
  polygon(ctx, [pt(G.T.x * 0.94, G.T.y * 0.94), pt(G.R.x * 0.94, G.R.y * 0.94), pt(G.B.x * 0.94, G.B.y * 0.94), pt(G.L.x * 0.94, G.L.y * 0.94)], '#74a552', '#39612d', 1);
  // path
  polygon(ctx, [pt(-G.halfW * 0.05, -G.halfH * 0.1), pt(G.halfW * 0.35, G.halfH * 0.55), pt(G.halfW * 0.16, G.halfH * 0.67), pt(-G.halfW * 0.25, G.halfH * 0.0)], '#d6c79d', null);
  // pond
  ctx.fillStyle = '#2f70c9'; ctx.beginPath(); ctx.ellipse(-G.halfW * 0.30, G.halfH * 0.20, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = '#8fc4ff'; ctx.beginPath(); ctx.moveTo(-G.halfW * 0.37, G.halfH * 0.20); ctx.lineTo(-G.halfW * 0.31, G.halfH * 0.20); ctx.stroke();
  // trees
  const trees = [[-14, -2, 13, '#1d4a2c', '#347a3e', '#69b25b'], [12, -8, 14, '#1d4a2c', '#275f35', '#4b964c'], [4, 7, 11, '#1d4a2c', '#347a3e', '#69b25b'], [20, 12, 10, '#1d4a2c', '#275f35', '#4b964c']];
  for (const [tx, ty, r, dark, mid, light] of trees) {
    ctx.fillStyle = '#4e311b'; ctx.fillRect(Math.round(tx - 2), Math.round(ty), 4, 10);
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(tx, ty - 5, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(tx - 2, ty - 7, r * 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = light; ctx.fillRect(Math.round(tx - r * 0.45), Math.round(ty - 8 - r * 0.4), Math.max(3, r * 0.3), Math.max(3, r * 0.3));
  }
  // flower dots
  ctx.fillStyle = '#f2c14e'; for (let i = 0; i < 5; i++) ctx.fillRect(Math.round(-22 + i * 10), Math.round(14 - (i % 2) * 4), 2, 2);
  ctx.fillStyle = '#e77b9a'; for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(-18 + i * 11), Math.round(-11 + (i % 2) * 5), 2, 2);
  return { height: 28, smoke: [] };
}

function drawStadium(ctx, G) {
  plinth(ctx, G, '#a5a294');
  const q = insetBase(G, 0.90, 0);
  const H = 12;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#b8b4a5', '#8f8c7f', '#c4c0b0', OUTLINE);
  // Stands tier: concentric diamonds stepping down to the pitch.
  const s1 = insetBase(G, 0.78, -H);
  polygon(ctx, [s1.T, s1.R, s1.B, s1.L], '#999688', '#4d4a41', 1);
  const s2 = insetBase(G, 0.66, -H);
  polygon(ctx, [s2.T, s2.R, s2.B, s2.L], '#7e7b6f', '#4d4a41', 1);
  const k = 0.56;
  const field = insetBase(G, k, -H);
  polygon(ctx, [field.T, field.R, field.B, field.L], '#5d9a4b', '#2b4f24', 1);
  // alternating mown stripes
  ctx.save();
  ctx.beginPath(); ctx.moveTo(field.T.x, field.T.y); ctx.lineTo(field.R.x, field.R.y); ctx.lineTo(field.B.x, field.B.y); ctx.lineTo(field.L.x, field.L.y); ctx.closePath(); ctx.clip();
  ctx.fillStyle = 'rgba(170,220,140,0.22)';
  for (let i = -3; i <= 3; i += 2) ctx.fillRect(i * 11, -40, 11, 80);
  ctx.restore();
  // pitch markings (drawn at the raised top level)
  ctx.save();
  ctx.translate(0, -H);
  ctx.strokeStyle = 'rgba(245,245,220,0.82)'; ctx.lineWidth = 1;
  ctx.strokeRect(-22, -8, 44, 16);
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // floodlight towers at the corners
  for (const [lx, ly] of [[s1.T.x * 0.92 - 2, s1.T.y * 0.92 - 4], [s1.R.x * 0.92, s1.R.y * 0.92 + 2], [s1.L.x * 0.92, s1.L.y * 0.92 + 2]]) {
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 28); ctx.stroke();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(Math.round(lx - 7), Math.round(ly - 35), 14, 8); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(lx - 6.5), Math.round(ly - 34.5), 13, 7);
    ctx.fillStyle = '#fff4c2'; ctx.fillRect(Math.round(lx - 4), Math.round(ly - 33), 8, 3);
  }
  // scoreboard on the near stand
  const bx = top.Bp.x + 10, by = top.Bp.y - 16;
  ctx.fillStyle = '#1e2a3a'; ctx.fillRect(Math.round(bx - 13), Math.round(by - 10), 26, 13); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.strokeRect(Math.round(bx - 12.5), Math.round(by - 9.5), 25, 12);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(Math.round(bx - 9), Math.round(by - 6), 18, 2); ctx.fillRect(Math.round(bx - 5), Math.round(by - 2), 10, 2);
  return { height: H + 30, smoke: [] };
}

function drawStation(ctx, G, b) {
  plinth(ctx, G, '#a8a598');
  // platform canopy
  const k = 0.74, dy = G.halfH * 0.12;
  const q = insetBase(G, k, dy);
  const H = 19;
  const top = extrude(ctx, q.T, q.R, q.B, q.L, H, '#c29a68', '#96744a', '#5f4a33', OUTLINE);
  roofPyramid(ctx, top.Tp, top.Rp, top.Bp, top.Lp, 8, '#7a4c35');
  panes(ctx, q.L, q.B, 1, 4, 4, 7, 4.5, '#ffe6a8', '#efe4cb');
  panes(ctx, q.B, q.R, 1, 3, 4, 7, 4.5, '#f6d896', '#efe4cb');
  wallPanel(ctx, q.B, q.R, 0.40, 0.62, 0.8, 8, '#3a2a1c', '#1c120a');
  // platform canopy along the right-front edge
  const c0 = { x: 12, y: 22 }, c1 = { x: 54, y: 1 }, c2 = { x: 60, y: 12 }, c3 = { x: 18, y: 35 };
  polygon(ctx, [c0, c1, c2, c3], '#e4ddc8', OUTLINE, 1);
  ctx.strokeStyle = '#8c3b2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c0.x + 2, c0.y - 3); ctx.lineTo(c3.x + 2, c3.y - 3); ctx.stroke();
  // columns
  for (const [px, py] of [[c0.x + 3, c0.y + 1], [c2.x - 2, c2.y + 2], [(c0.x + c2.x) / 2, (c0.y + c2.y) / 2 + 2]]) {
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 11); ctx.stroke();
    ctx.strokeStyle = '#ddd4bb'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 10); ctx.stroke();
  }
  // station clock / sign
  const sx = top.Bp.x * 0.15, sy = top.Tp.y - 10;
  ctx.fillStyle = '#f4ecd6'; ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = '#2c2a26'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 4); ctx.moveTo(sx, sy); ctx.lineTo(sx + 3, sy + 1); ctx.stroke();
  // tiny rails alongside platform
  ctx.strokeStyle = '#6a5542'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, 36); ctx.lineTo(58, 10); ctx.stroke();
  ctx.strokeStyle = '#c4cbd0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, 35); ctx.lineTo(58, 9); ctx.moveTo(6, 38); ctx.lineTo(60, 12); ctx.stroke();
  return { height: H + 26, smoke: [] };
}

function drawCivic(ctx, G, b) {
  switch (b.kind) {
    case 'police': return drawPolice(ctx, G, b);
    case 'fire': return drawFire(ctx, G, b);
    case 'school': return drawSchool(ctx, G, b);
    case 'hospital': return drawHospital(ctx, G, b);
    case 'park': return drawPark(ctx, G);
    case 'stadium': return drawStadium(ctx, G);
    default: return drawGeneric(ctx, G, b, GENERIC_COLORS[b.kind] || { h: 24 });
  }
}


// ---- Generic fallback (replaced/extended by later building prompts) --------
function drawGeneric(ctx, G, b, colors) {
  const k = 0.72;
  const H = colors.h ?? (18 + Math.min(4, b.level || 1) * 8);
  const baseYOff = 8;
  const T = pt(G.T.x * k, G.T.y * k + baseYOff), R = pt(G.R.x * k, G.R.y * k), B = pt(G.B.x * k, G.B.y * k), L = pt(G.L.x * k, G.L.y * k + baseYOff);
  extrude(ctx, T, R, B, L, H, colors.left || '#b9a27c', colors.right || '#8a704d', colors.roof || '#6e5a3f');
  panes(ctx, L, B, Math.max(1, Math.floor(H / 12)), 3, 5, 11, 5, colors.window || '#f2d37a');
  panes(ctx, B, R, Math.max(1, Math.floor(H / 12)), 3, 5, 11, 5, colors.window || '#e8c36a');
  return { height: H + 6, smoke: [] };
}

const GENERIC_COLORS = {
  police: { left: '#6f89c4', right: '#4d66a1', roof: '#2f447a', window: '#d8ecff', h: 26 },
  fire: { left: '#c45b4e', right: '#9b3d33', roof: '#6d2820', window: '#ffe0a8', h: 26 },
  school: { left: '#c9a66a', right: '#a17f47', roof: '#6b4f30', window: '#d8efff', h: 24 },
  hospital: { left: '#e5e2d8', right: '#bcb9ae', roof: '#8a877e', window: '#9fd7ff', h: 30 },
  stadium: { left: '#c4c1b1', right: '#9b988a', roof: '#7d9a55', window: '#fff4d0', h: 18 },
  park: { left: '#5b9d4d', right: '#407c36', roof: '#3a6e30', window: '#a6d77f', h: 10 },
  pump: { left: '#5f9ed6', right: '#3c74ad', roof: '#244c7a', window: '#d2f0ff', h: 18 },
  'water-tower': { left: '#cbc4b3', right: '#9e9788', roof: '#6b665c', window: '#bfe6ff', h: 26 },
  'rail-station': { left: '#b98f63', right: '#8d6743', roof: '#5b4531', window: '#ffe7a8', h: 22 },
  park2: { left: '#5b9d4d', right: '#407c36', roof: '#3a6e30', window: '#a6d77f', h: 10 },
};

const SMOKE_BUILDINGS = new Set(['factory', 'plant', 'coal', 'oil', 'nuclear']);

// Pure mapping from a building to the visual family/tier it should use.
// Exported so tests can verify coverage without a canvas.
export function chooseSpritePlan(b) {
  if (b.kind === 'plant') return { family: 'plant', tier: 'plant', variant: b.source || 'coal' };
  if (b.kind === 'pump') return { family: 'pump', tier: 'utility' };
  if (b.kind === 'water-tower') return { family: 'water-tower', tier: 'utility' };
  if (b.kind === 'park' || b.kind === 'police' || b.kind === 'fire' || b.kind === 'school' || b.kind === 'hospital' || b.kind === 'stadium' || b.kind === 'rail-station') {
    return { family: b.kind, tier: 'civic' };
  }
  const wide = (b.w || 1) * (b.h || 1) > 1;
  const lvl = Math.max(1, b.level || 1);
  if (b.type === 'R' || b.kind === 'R') {
    if (wide) return { family: 'apartment-block', tier: 'block' };
    return lvl >= 2 ? { family: 'apartment', tier: 'apartment' } : { family: 'house', tier: 'house' };
  }
  if (b.type === 'C' || b.kind === 'C') {
    if (wide) return { family: 'office-block', tier: 'block' };
    return lvl >= 2 ? { family: 'office', tier: 'office' } : { family: 'shop', tier: 'shop' };
  }
  if (b.type === 'I' || b.kind === 'I') {
    if (wide) return { family: 'factory-complex', tier: 'block' };
    if (lvl >= 2) return { family: 'factory-large', tier: 'factory' };
    return { family: 'factory', tier: 'factory' };
  }
  return { family: 'generic', tier: 'generic' };
}

function spriteKey(b) {
  return [b.kind, b.type, b.source, b.variant, b.level, b.w, b.h, b.abandoned ? 1 : 0, b.family || '', b.upgraded ? 'U' : ''].join('|');
}

// Procedural fallback upgrade cue: gold crown, pennant and a base ledger band.
function drawUpgradeOverlay(ctx, G, meta) {
  const topY = -(meta.height || 30) - 2;
  ctx.save();
  // gilded base band
  ctx.fillStyle = '#e4b03a';
  ctx.fillRect(-G.halfW * 0.86, -G.halfH * 0.5 - 7, G.halfW * 1.72, 3);
  ctx.fillStyle = '#8a5f0a';
  ctx.fillRect(-G.halfW * 0.86, -G.halfH * 0.5 - 4, G.halfW * 1.72, 1);
  // rooftop gold plaque
  polygon(ctx, [pt(0, topY - 6), pt(7, topY), pt(0, topY + 6), pt(-7, topY)], '#f2c14e', '#5a3d0a', 1);
  // pennant pole + flag
  ctx.strokeStyle = '#3a3326'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, topY - 5); ctx.lineTo(0, topY - 21); ctx.stroke();
  ctx.fillStyle = '#b63a2c'; ctx.fillRect(1, topY - 21, 9, 6);
  ctx.fillStyle = '#f6efd9'; ctx.fillRect(1, topY - 18, 9, 1);
  ctx.restore();
}

export function getBuildingSprite(b) {
  const key = spriteKey(b);
  if (cache.has(key)) return cache.get(key);
  const G = geom(b.w, b.h);
  // Generous margins so tall stacks and towers never clip.
  const topPad = 96, sidePad = 14, bottomPad = 14;
  const W = Math.ceil(G.halfW * 2 + sidePad * 2);
  const H = Math.ceil(topPad + G.halfH * 2 + bottomPad + 26);
  const { canvas, ctx } = canvasOf(W, H);
  const ax = G.halfW + sidePad;
  const ay = H - bottomPad - G.halfH;
  ctx.save();
  ctx.translate(Math.round(ax), Math.round(ay));

  // Ground shadow under the whole footprint
  ctx.globalAlpha = 0.20; ctx.fillStyle = '#06150a';
  ctx.beginPath(); ctx.ellipse(0, G.halfH * 0.3, G.halfW * 0.92, G.halfH * 0.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  let meta = { height: 30, smoke: [] };
  if (b.kind === 'plant') {
    const src = b.source || 'coal';
    if (src === 'coal') meta = drawCoal(ctx, G, b);
    else if (src === 'oil') meta = drawOil(ctx, G);
    else if (src === 'wind') meta = drawWind(ctx, G);
    else if (src === 'solar') meta = drawSolar(ctx, G);
    else meta = drawNuclear(ctx, G);
  } else if (b.kind === 'pump') {
    meta = drawPump(ctx, G, b);
  } else if (b.kind === 'water-tower') {
    meta = drawWaterTower(ctx, G, b);
  } else if (b.type === 'R' || b.kind === 'R') {
    const plan = chooseSpritePlan(b);
    if (plan.family === 'house') meta = drawHouse(ctx, G, b);
    else if (plan.family === 'apartment-block') meta = drawApartmentBlock(ctx, G, b);
    else meta = drawApartment(ctx, G, b);
  } else if (b.type === 'C' || b.kind === 'C') {
    const plan = chooseSpritePlan(b);
    if (plan.family === 'shop') meta = drawShop(ctx, G, b);
    else if (plan.family === 'office-block') meta = drawOfficeBlock(ctx, G, b);
    else meta = drawOffice(ctx, G, b);
  } else if (b.type === 'I' || b.kind === 'I') {
    const plan = chooseSpritePlan(b);
    meta = plan.tier === 'block' ? drawFactoryComplex(ctx, G, b) : drawFactory(ctx, G, b, plan.family === 'factory-large');
  } else if (['police', 'fire', 'school', 'hospital', 'park', 'stadium'].includes(b.kind)) {
    meta = drawCivic(ctx, G, b);
  } else if (b.kind === 'rail-station') {
    meta = drawStation(ctx, G, b);
  } else {
    meta = drawGeneric(ctx, G, b, GENERIC_COLORS[b.kind] || { h: 20 + (b.level || 1) * 6 });
  }
  if (b.upgraded) drawUpgradeOverlay(ctx, G, meta);
  ctx.restore();

  if (b.abandoned) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(20,18,16,0.56)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  const rendered = renderedBuildingSprite(b, meta, key);
  if (rendered) {
    cache.set(key, rendered);
    return rendered;
  }
  const sprite = { canvas, ax, ay, meta, key, w: W, h: H };
  cache.set(key, sprite);
  return sprite;
}

// Item id for the rendered art pack (null when the kind has no render).
export function renderedBuildingId(b) {
  const plan = chooseSpritePlan(b);
  if (plan.family === 'generic') return null;
  if (plan.family === 'plant') return 'building-' + (b.source || 'coal') + '-plant';
  if (plan.family === 'pump') return 'building-pump';
  if (plan.family === 'water-tower') return 'building-water-tower';
  if (plan.family === 'rail-station') return 'building-station';
  return 'building-' + plan.family;
}

// Candidate asset ids in preference order: upgraded art first when upgraded.
export function renderedBuildingIds(b) {
  const base = renderedBuildingId(b);
  if (!base) return [];
  return b && b.upgraded ? [base + '-upgraded', base] : [base];
}

// Rendered building sprites (sprites/building-*.png): polished 3D renders
// with the same footprint anchors; meta (smoke emitters etc.) comes from the
// procedural pass so ambient life keeps working.
function renderedBuildingSprite(b, meta, key) {
  const ids = renderedBuildingIds(b);
  let art = null;
  for (const id of ids) {
    art = getRenderAsset('buildings', id);
    if (art) break;
  }
  if (!art) return null;
  let cv = art.img;
  if (b.abandoned) {
    const ab = canvasOf(art.img.width, art.img.height);
    ab.ctx.drawImage(art.img, 0, 0);
    ab.ctx.globalCompositeOperation = 'source-atop';
    ab.ctx.fillStyle = 'rgba(20,18,16,0.56)';
    ab.ctx.fillRect(0, 0, art.img.width, art.img.height);
    ab.ctx.globalCompositeOperation = 'source-over';
    cv = ab.canvas;
  }
  return { canvas: cv, ax: art.ax, ay: art.ay, meta, key: key + '|r', w: art.img.width, h: art.img.height };
}

export function buildingSmokeEmitters(b) {
  if (!b || b.abandoned) return [];
  if (b.kind === 'plant' || b.kind === 'factory') {
    const sprite = getBuildingSprite(b);
    return (sprite.meta.smoke || []).map(s => ({ dx: s.dx, dy: s.dy }));
  }
  return [];
}
