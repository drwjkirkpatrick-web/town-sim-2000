// Cached pixel-art sprites for terrain decoration: trees and small ground
// details. Everything is drawn with 2px cells so the result keeps chunky,
// deliberate pixels when the canvas is scaled at high DPI.
import { hash2d } from '../core/rng.js';
import { PALETTE } from './palette.js';

export function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function blob(ctx, cx, cy, rx, ry, seed, colors, cell = 2) {
  const x0 = Math.floor((cx - rx) / cell) * cell;
  const x1 = Math.ceil((cx + rx) / cell) * cell;
  const y0 = Math.floor((cy - ry) / cell) * cell;
  const y1 = Math.ceil((cy + ry) / cell) * cell;
  for (let y = y0; y < y1; y += cell) {
    for (let x = x0; x < x1; x += cell) {
      const dx = (x + cell / 2 - cx) / rx;
      const dy = (y + cell / 2 - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      const n = hash2d(x / cell, y / cell, seed);
      let color;
      if (d > 0.78) color = colors[0];
      else if (dx + dy < -0.45 || (dx < -0.15 && n > 0.45)) color = colors[colors.length - 1];
      else if (n > 0.72) color = colors[colors.length - 2];
      else color = colors[1 + Math.floor(n * 2) % Math.max(1, colors.length - 2)];
      ctx.fillStyle = color;
      ctx.fillRect(x, y, cell, cell);
    }
  }
}

function drawTreeSprite(variant) {
  const W = 56, H = 66, AX = 28, AY = 58;
  const { canvas, ctx } = createCanvas(W, H);
  // Ground shadow
  ctx.fillStyle = PALETTE.shadow;
  for (let i = -3; i <= 3; i++) ctx.fillRect(AX + i * 4 - 2, AY + 1 + Math.abs(i) * -1, 10, 3);
  // Trunk
  ctx.fillStyle = PALETTE.treeTrunkDark;
  ctx.fillRect(AX - 3, AY - 16, 6, 16);
  ctx.fillStyle = PALETTE.treeTrunk;
  ctx.fillRect(AX - 1, AY - 17, 3, 16);
  ctx.fillRect(AX - 8, AY - 21, 6, 3);
  if (variant === 2) {
    // Tall cypress: stacked narrow blobs
    blob(ctx, AX, AY - 25, 9, 16, 100 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX, AY - 39, 8, 13, 120 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX, AY - 50, 5, 8, 140 + variant, PALETTE.treeLeaves, 2);
  } else if (variant === 3) {
    // Low bush cluster
    blob(ctx, AX - 9, AY - 10, 12, 9, 300 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX + 8, AY - 9, 11, 8, 310 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX, AY - 16, 12, 11, 320 + variant, PALETTE.treeLeaves, 2);
  } else {
    // Broad oak / maple canopy
    blob(ctx, AX - 11, AY - 22, 13, 11, 500 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX + 11, AY - 23, 13, 11, 510 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX, AY - 33, 17, 15, 520 + variant, PALETTE.treeLeaves, 2);
    blob(ctx, AX - 1, AY - 21, 15, 11, 530 + variant, PALETTE.treeLeaves, 2);
    if (variant === 0) {
      // A few bright leaf pixels on the sunlit crown
      ctx.fillStyle = '#8cc86c';
      for (const [x, y] of [[-9, -42], [-5, -44], [-11, -38], [4, -45], [8, -41], [-2, -40]]) {
        ctx.fillRect(AX + x, AY + y, 2, 2);
      }
    }
  }
  return { canvas, ax: AX, ay: AY, variant };
}

let treeCache = null;
export function getTreeSprites() {
  if (!treeCache) treeCache = [0, 1, 2, 3].map(drawTreeSprite);
  return treeCache;
}

export function drawTree(ctx, x, y, variant, zoom = 1) {
  const sprite = getTreeSprites()[variant & 3];
  const dx = Math.round(x - sprite.ax * zoom);
  const dy = Math.round(y - sprite.ay * zoom);
  ctx.drawImage(sprite.canvas, dx, dy, Math.round(sprite.canvas.width * zoom), Math.round(sprite.canvas.height * zoom));
}

// Tiny deterministic grass/sand speckles drawn directly on a tile top.
export function drawGroundDetails(ctx, sx, sy, x, y, seed, kind, zoom = 1, time = 0) {
  const cell = Math.max(2, Math.round(2 * zoom));
  if (kind === 'beach') {
    for (let k = 0; k < 3; k++) {
      const h1 = hash2d(x * 5 + k, y * 7 - k, seed + 401);
      const h2 = hash2d(x * 3 - k, y * 11 + k, seed + 409);
      const px = Math.round(sx + (h1 - 0.5) * 34 * zoom);
      const py = Math.round(sy + (h2 - 0.5) * 14 * zoom);
      ctx.fillStyle = PALETTE.beachSpeck[k % 2];
      ctx.fillRect(px, py, cell, cell);
    }
    return;
  }
  if (kind !== 'grass') return;
  for (let k = 0; k < 4; k++) {
    const h1 = hash2d(x * 13 + k, y * 17 - k, seed + 501);
    const h2 = hash2d(x * 7 - k, y * 19 + k, seed + 509);
    const px = Math.round(sx + (h1 - 0.5) * 36 * zoom);
    const py = Math.round(sy + (h2 - 0.5) * 15 * zoom);
    ctx.fillStyle = PALETTE.grassTuft[(x + y + k) % PALETTE.grassTuft.length];
    ctx.fillRect(px, py, cell, Math.max(1, Math.round(zoom)));
    ctx.fillRect(px + cell, py - Math.max(1, Math.round(zoom)), cell, Math.max(1, Math.round(zoom)));
  }
}

export function drawWaterGlints(ctx, sx, sy, x, y, seed, zoom, time) {
  const glints = 3;
  for (let k = 0; k < glints; k++) {
    const h1 = hash2d(x * 23 + k * 3, y * 29 - k, seed + 607);
    const h2 = hash2d(x * 19 - k, y * 31 + k * 5, seed + 613);
    const phase = hash2d(x + k * 7, y + k * 11, seed + 619) * Math.PI * 2;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 1.35 + phase));
    const ox = (h1 - 0.5) * 34 * zoom;
    const oy = (h2 - 0.5) * 14 * zoom;
    const len = Math.max(3, Math.round((5 + h1 * 7) * zoom));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = k === 0 ? PALETTE.waterGlint[1] : PALETTE.waterGlint[0];
    ctx.fillRect(Math.round(sx + ox - len / 2), Math.round(sy + oy), len, Math.max(1, Math.round(zoom)));
    if (h1 > 0.55) {
      ctx.fillStyle = PALETTE.waterGlint[2];
      ctx.fillRect(Math.round(sx + ox), Math.round(sy + oy), Math.max(2, Math.round(2 * zoom)), Math.max(1, Math.round(zoom)));
    }
  }
  ctx.globalAlpha = 1;
}
