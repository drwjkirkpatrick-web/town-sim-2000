// Procedural isometric building sprites drawn to cached canvases. Prompt 13
// introduces the five power plants; later prompts add zone architecture and
// civic services to the same factory. All art is original and code-drawn.
import { HALF_W, HALF_H } from '../core/iso.js';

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

function spriteKey(b) {
  return [b.kind, b.type, b.source, b.variant, b.level, b.w, b.h, b.abandoned ? 1 : 0, b.family || ''].join('|');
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
  } else {
    meta = drawGeneric(ctx, G, b, GENERIC_COLORS[b.kind] || { h: 20 + (b.level || 1) * 6 });
  }
  ctx.restore();

  if (b.abandoned) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(20,18,16,0.56)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  const sprite = { canvas, ax, ay, meta, key, w: W, h: H };
  cache.set(key, sprite);
  return sprite;
}

export function buildingSmokeEmitters(b) {
  if (!b || b.abandoned) return [];
  if (b.kind === 'plant' || b.kind === 'factory') {
    const sprite = getBuildingSprite(b);
    return (sprite.meta.smoke || []).map(s => ({ dx: s.dx, dy: s.dy }));
  }
  return [];
}
