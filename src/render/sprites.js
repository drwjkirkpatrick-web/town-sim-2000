// Cached pixel-art sprites for terrain decoration: trees and small ground
// details. Everything is drawn with 2px cells so the result keeps chunky,
// deliberate pixels when the canvas is scaled at high DPI.
import { hash2d } from '../core/rng.js';
import { TREE_VARIETIES } from '../core/variety.js';
import { TILE_W } from '../core/iso.js';
import { PALETTE } from './palette.js';
import { getRenderAsset } from './renderAssets.js';

const TREE_ART_SCALE = TILE_W / 64; // procedural trees match the 96px tile grid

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

// 24 original tree and shrub species. Each has its own silhouette and leaf
// palette so a wooded valley reads as a real mix, not recoloured copies.
export const TREE_SPECIES = [
  { name: 'Valley Oak', kind: 'round', trunk: '#5a3c27', trunkLight: '#7a5436', leaf: ['#173d25', '#22562f', '#2f6f39', '#428a46', '#63ad57'] },
  { name: 'Sugar Maple', kind: 'round', trunk: '#5e3f2b', trunkLight: '#7f5a3c', leaf: ['#1f4627', '#2c6333', '#3b7d3d', '#559a4c', '#7ebf62'] },
  { name: 'Shade Elm', kind: 'round', trunk: '#4e3524', trunkLight: '#6f4f34', leaf: ['#153a26', '#1f5232', '#2a6b3d', '#3c8449', '#5ca35c'] },
  { name: 'Silver Birch', kind: 'birch', trunk: '#e6e2d4', trunkLight: '#fbf8ee', leaf: ['#3b6b2e', '#5b8f3c', '#7cae4b', '#a3c95f', '#cde182'] },
  { name: 'Copper Beech', kind: 'round', trunk: '#594233', trunkLight: '#775b47', leaf: ['#3a4a1f', '#526326', '#6d7c2f', '#8e9a3e', '#b5bd57'] },
  { name: 'Ponderosa Pine', kind: 'conifer', trunk: '#5b402d', trunkLight: '#7c5a3f', leaf: ['#143a2a', '#1d4f37', '#296545', '#397c54', '#579a6c'] },
  { name: 'Blue Spruce', kind: 'conifer', trunk: '#584538', trunkLight: '#79604e', leaf: ['#1a3f47', '#24535c', '#326a72', '#4a858b', '#6fa8aa'] },
  { name: 'Balsam Fir', kind: 'conifer', trunk: '#4d3829', trunkLight: '#6f523c', leaf: ['#103526', '#184532', '#22583d', '#306f4b', '#4b8f63'] },
  { name: 'Red Cedar', kind: 'conifer', trunk: '#5c3d2d', trunkLight: '#7c5842', leaf: ['#1c3d2c', '#2a5238', '#3b6a45', '#518454', '#76a56e'] },
  { name: 'Lombardy Poplar', kind: 'columnar', trunk: '#5a4330', trunkLight: '#7a5e43', leaf: ['#1f4b28', '#2e6433', '#3f803c', '#5b9d48', '#80bd60'] },
  { name: 'Italian Cypress', kind: 'columnar', trunk: '#4e3a2c', trunkLight: '#6e5541', leaf: ['#122f26', '#1b4231', '#25573c', '#347049', '#4d8c5e'] },
  { name: 'Quaking Aspen', kind: 'birch', trunk: '#ddd9c8', trunkLight: '#f4f0df', leaf: ['#47702c', '#69913a', '#8fb34c', '#b6d062', '#dbe98a'] },
  { name: 'Autumn Maple', kind: 'round', trunk: '#57392a', trunkLight: '#79523b', leaf: ['#7a2418', '#a4361e', '#c74e25', '#e06e2d', '#f09a45'] },
  { name: 'Scarlet Oak', kind: 'round', trunk: '#513a2d', trunkLight: '#715240', leaf: ['#6d1b1b', '#912820', '#b53a25', '#d45a2c', '#ec8441'] },
  { name: 'Golden Ginkgo', kind: 'round', trunk: '#5f4934', trunkLight: '#816549', leaf: ['#7d641c', '#a08222', '#c2a12b', '#ddbd3a', '#f3d85c'] },
  { name: 'Wild Cherry', kind: 'round', trunk: '#5a3a33', trunkLight: '#7d5449', leaf: ['#8d3f5a', '#b45773', '#d27b92', '#e8a3b4', '#f7c9d3'], blossom: true },
  { name: 'Flowering Dogwood', kind: 'round', trunk: '#584335', trunkLight: '#7a5f4a', leaf: ['#b98a8e', '#d5a8a9', '#e8c5c1', '#f4dfd7', '#fff4ec'], blossom: true },
  { name: 'Weeping Willow', kind: 'willow', trunk: '#5b4632', trunkLight: '#7c6347', leaf: ['#38512a', '#4f6c32', '#68853b', '#849e48', '#a6bb5e'] },
  { name: 'Weeping Birch', kind: 'willow', trunk: '#d9d4c1', trunkLight: '#f2edda', leaf: ['#55752f', '#77943c', '#9bb34b', '#bfd160', '#dde98a'] },
  { name: 'Hawthorn', kind: 'round', trunk: '#4f382c', trunkLight: '#70523f', leaf: ['#1d4428', '#2a5d33', '#397a3d', '#50964a', '#74b45d'], berries: '#c0392b' },
  { name: 'Juniper Bush', kind: 'bush', trunk: '#534434', trunkLight: '#715e49', leaf: ['#1b4342', '#275b59', '#367472', '#4a8f8b', '#70aeaa'] },
  { name: 'Berry Thicket', kind: 'bush', trunk: '#4f3d2d', trunkLight: '#6e5842', leaf: ['#1c4528', '#295e33', '#3a7b3d', '#52974a', '#76b65e'], berries: '#d23b4a' },
  { name: 'Flowering Shrub', kind: 'bush', trunk: '#554332', trunkLight: '#755e46', leaf: ['#24512d', '#346b37', '#498540', '#66a14c', '#8dbf63'], flowers: ['#e58aa5', '#f2c14e', '#fff2d8'] },
  { name: 'Ancient Snag', kind: 'dead', trunk: '#634b37', trunkLight: '#84664c', leaf: ['#3b3027', '#4c3d31', '#5e4c3c', '#735f4b', '#88735a'] },
];

function treeTrunk(ctx, AX, AY, species, height = 16, width = 6) {
  ctx.fillStyle = species.trunk;
  ctx.fillRect(AX - Math.floor(width / 2), AY - height, width, height);
  ctx.fillStyle = species.trunkLight;
  ctx.fillRect(AX - Math.floor(width / 2) + 1, AY - height + 1, Math.max(2, width - 3), height - 1);
  // root flare
  ctx.fillStyle = species.trunk;
  ctx.fillRect(AX - Math.floor(width / 2) - 2, AY - 3, width + 4, 3);
  if (species.kind === 'birch') {
    ctx.fillStyle = '#3a352e';
    for (let k = 0; k < 5; k++) ctx.fillRect(AX - 2 + (k % 2) * 2, AY - height + 3 + k * 3, 5, 1);
  }
}

function conifer(ctx, AX, AY, variant, species) {
  const c = species.leaf;
  treeTrunk(ctx, AX, AY, species, 10, 5);
  const layers = 4 + (variant % 2);
  const topY = 4 + (variant % 3) * 2;
  for (let L = 0; L < layers; L++) {
    const t = L / (layers - 1);
    const y = topY + t * 38;
    const half = 4 + t * 17;
    // dark underside
    ctx.fillStyle = c[0];
    ctx.beginPath(); ctx.moveTo(AX, y); ctx.lineTo(AX + half, y + 15); ctx.lineTo(AX + half - 4, y + 17); ctx.lineTo(AX, y + 13); ctx.lineTo(AX - half + 4, y + 17); ctx.lineTo(AX - half, y + 15); ctx.closePath(); ctx.fill();
    // body
    ctx.fillStyle = c[1 + L % 2];
    ctx.beginPath(); ctx.moveTo(AX, y); ctx.lineTo(AX + half - 2, y + 13); ctx.lineTo(AX - half + 2, y + 13); ctx.closePath(); ctx.fill();
    // lit left fringe
    ctx.fillStyle = c[3];
    ctx.beginPath(); ctx.moveTo(AX - 1, y + 2); ctx.lineTo(AX - half + 4, y + 13); ctx.lineTo(AX - half + 9, y + 14); ctx.lineTo(AX - 2, y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c[4];
    for (let k = 0; k < 3; k++) ctx.fillRect(AX - 6 - k * 3, y + 8 + k * 2, 2, 2);
  }
  ctx.fillStyle = c[2];
  ctx.fillRect(AX - 2, topY - 2, 4, 5);
}

function roundCanopy(ctx, AX, AY, variant, species, big = 17) {
  treeTrunk(ctx, AX, AY, species, 18 + (variant % 3) * 2, 6);
  const c = species.leaf;
  const seed = 700 + variant * 17;
  const off = (variant % 3) - 1;
  blob(ctx, AX - 11 + off, AY - 23, 13, 11, seed, c, 2);
  blob(ctx, AX + 11 - off, AY - 24, 13, 11, seed + 3, c, 2);
  blob(ctx, AX, AY - 34, big, big - 2, seed + 5, c, 2);
  blob(ctx, AX - 1, AY - 21, 15, 11, seed + 7, c, 2);
  // sunlit pixels
  ctx.fillStyle = c[4];
  for (const [dx, dy] of [[-8, -40], [-4, -42], [-10, -36], [4, -43], [8, -39], [-1, -38]]) ctx.fillRect(AX + dx + off, AY + dy, 2, 2);
  if (species.berries) {
    ctx.fillStyle = species.berries;
    for (const [dx, dy] of [[-9, -24], [7, -30], [11, -19], [-3, -34], [2, -22]]) ctx.fillRect(AX + dx, AY + dy, 2, 2);
  }
  if (species.blossom) {
    ctx.fillStyle = c[4];
    for (const [dx, dy] of [[-13, -29], [13, -34], [2, -44], [-5, -20], [16, -21]]) ctx.fillRect(AX + dx, AY + dy, 3, 2);
  }
}

function drawTreeSprite(variant) {
  const W = 56, H = 66, AX = 28, AY = 58;
  const S = TREE_ART_SCALE;
  const { canvas, ctx } = createCanvas(Math.ceil(W * S), Math.ceil(H * S));
  ctx.scale(S, S);
  const v = ((Math.trunc(Number(variant)) || 0) % TREE_VARIETIES + TREE_VARIETIES) % TREE_VARIETIES;
  const species = TREE_SPECIES[v];
  // Ground shadow
  ctx.fillStyle = PALETTE.shadow;
  for (let i = -3; i <= 3; i++) ctx.fillRect(AX + i * 4 - 2, AY + 1 - Math.abs(i), 10, 3);
  const c = species.leaf;
  if (species.kind === 'conifer') {
    conifer(ctx, AX, AY, v, species);
  } else if (species.kind === 'columnar') {
    treeTrunk(ctx, AX, AY, species, 12, 5);
    blob(ctx, AX, AY - 22, 8, 12, 100 + v, c, 2);
    blob(ctx, AX, AY - 36, 8, 13, 120 + v, c, 2);
    blob(ctx, AX, AY - 49, 5, 8, 140 + v, c, 2);
    ctx.fillStyle = c[4];
    for (const [dx, dy] of [[-4, -44], [-5, -32], [-4, -20], [1, -50]]) ctx.fillRect(AX + dx, AY + dy, 2, 2);
  } else if (species.kind === 'birch') {
    treeTrunk(ctx, AX, AY, species, 32, 4);
    const seed = 300 + v * 11;
    blob(ctx, AX - 9, AY - 34, 12, 10, seed, c, 2);
    blob(ctx, AX + 9, AY - 36, 12, 10, seed + 2, c, 2);
    blob(ctx, AX, AY - 44, 12, 11, seed + 4, c, 2);
    ctx.fillStyle = c[4];
    for (const [dx, dy] of [[-8, -46], [3, -50], [8, -39], [-12, -33]]) ctx.fillRect(AX + dx, AY + dy, 2, 2);
  } else if (species.kind === 'willow') {
    treeTrunk(ctx, AX, AY, species, 20, 6);
    const seed = 500 + v * 13;
    blob(ctx, AX, AY - 34, 19, 12, seed, c, 2);
    blob(ctx, AX - 12, AY - 26, 11, 10, seed + 2, c, 2);
    blob(ctx, AX + 12, AY - 26, 11, 10, seed + 4, c, 2);
    // hanging strands
    for (let k = 0; k < 8; k++) {
      const dx = -22 + k * 6 + (v % 2);
      const len = 14 + ((k * 5 + v) % 12);
      ctx.fillStyle = c[2 + (k % 2)];
      for (let yy = AY - 28; yy < AY - 28 + len; yy += 3) ctx.fillRect(AX + dx, yy, 2, 3);
      ctx.fillStyle = c[4]; ctx.fillRect(AX + dx, AY - 28 + len - 1, 2, 2);
    }
    ctx.fillStyle = c[4]; ctx.fillRect(AX - 10, AY - 42, 3, 2); ctx.fillRect(AX + 4, AY - 44, 3, 2);
  } else if (species.kind === 'bush') {
    const seed = 800 + v * 7;
    blob(ctx, AX - 9, AY - 9, 12, 9, seed, c, 2);
    blob(ctx, AX + 9, AY - 8, 11, 8, seed + 2, c, 2);
    blob(ctx, AX, AY - 15, 12 + (v % 3), 11, seed + 4, c, 2);
    if (species.berries) {
      ctx.fillStyle = species.berries;
      for (const [dx, dy] of [[-10, -13], [4, -18], [10, -9], [-2, -8], [3, -12]]) ctx.fillRect(AX + dx, AY + dy, 2, 2);
    }
    if (species.flowers) {
      for (let k = 0; k < 5; k++) { ctx.fillStyle = species.flowers[k % species.flowers.length]; ctx.fillRect(AX - 12 + k * 5 + (v % 3), AY - 16 + (k % 3) * 3, 2, 2); }
    }
    ctx.fillStyle = c[4]; ctx.fillRect(AX - 4, AY - 22, 3, 2); ctx.fillRect(AX + 6, AY - 18, 2, 2);
  } else if (species.kind === 'dead') {
    treeTrunk(ctx, AX, AY, species, 26, 8);
    ctx.strokeStyle = species.trunk; ctx.lineWidth = 4; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(AX, AY - 20); ctx.lineTo(AX - 14, AY - 36); ctx.lineTo(AX - 18, AY - 46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(AX + 1, AY - 22); ctx.lineTo(AX + 15, AY - 38); ctx.lineTo(AX + 20, AY - 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(AX, AY - 24); ctx.lineTo(AX + 2, AY - 44); ctx.lineTo(AX - 2, AY - 52); ctx.stroke();
    ctx.strokeStyle = species.trunkLight; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(AX - 1, AY - 20); ctx.lineTo(AX - 15, AY - 35); ctx.lineTo(AX - 19, AY - 45); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(AX + 2, AY - 23); ctx.lineTo(AX + 16, AY - 37); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(AX + 1, AY - 25); ctx.lineTo(AX + 3, AY - 43); ctx.stroke();
    // hollow
    ctx.fillStyle = '#241d17'; ctx.beginPath(); ctx.ellipse(AX + 1, AY - 12, 3.5, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c[3]; ctx.fillRect(AX + 2, AY - 28, 2, 2); ctx.fillRect(AX - 12, AY - 30, 2, 2);
  } else {
    roundCanopy(ctx, AX, AY, v, species, 16 + (v % 3));
  }
  return { canvas, ax: AX * S, ay: AY * S, variant: v, species: species.name, kind: species.kind };
}

let treeCache = null;
export function getTreeSprites() {
  if (!treeCache) treeCache = Array.from({ length: TREE_VARIETIES }, (_, v) => drawTreeSprite(v));
  return treeCache;
}

function treeSlug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Swap in the polished rendered sprites (sprites/tree-*.png) once the art
// pack has loaded. Mutates the cached sprite objects in place so the
// renderer's cached treeSprites array picks the renders up on the next frame.
export function applyRenderedTrees() {
  for (const sprite of getTreeSprites()) {
    const art = getRenderAsset('trees', 'tree-' + treeSlug(sprite.species));
    if (art) { sprite.canvas = art.img; sprite.ax = art.ax; sprite.ay = art.ay; }
  }
}

export function drawTree(ctx, x, y, variant, zoom = 1) {
  const sprites = getTreeSprites();
  const sprite = sprites[((Math.trunc(Number(variant)) || 0) % sprites.length + sprites.length) % sprites.length];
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
