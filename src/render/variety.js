// Procedural style bank: 24 distinct palettes/feature sets for each major zone
// building family. Pure data and deterministic helpers so it can be tested in Node.
import { BUILDING_VARIETIES, MAJOR_BUILDING_FAMILIES } from '../core/variety.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) + (c(r) << 16) + (c(g) << 8) + c(b)).toString(16).slice(1)}`;
}
export function shade(hex, amt) {
  if (!hex || hex[0] !== '#') return hex;
  const [r, g, b] = hexToRgb(hex);
  // Positive amounts lift toward warm cream; negative amounts sink toward ink.
  if (amt >= 0) return rgbToHex(r + (247 - r) * amt, g + (240 - g) * amt, b + (218 - b) * amt);
  return rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}

const WALLS = {
  house: ['#e2cfa4', '#dcd8c8', '#e6d8b8', '#d3c19b', '#dfd6bf', '#e5d9c6', '#efd3b4', '#c7d5c1', '#e6cfc2', '#d6c7a8', '#cbd6dd', '#e9dcc3'],
  apartment: ['#d2b98e', '#c98b78', '#b7b6b0', '#d5c59a', '#c9b29c', '#b4c2b0', '#d6c2a8', '#b8a8a0', '#c7b596', '#d8c9b0', '#a9b5bd', '#d0a890'],
  'apartment-block': ['#c9b8a0', '#b58d7c', '#a9adb2', '#cec09e', '#d4b7a0', '#9fb5a6', '#bfa98e', '#a89b94', '#c4b08f', '#d6c4aa', '#9aa9b2', '#c79f8c'],
  shop: ['#e0c9a0', '#bfd3df', '#d9cda9', '#e5d2c1', '#e7d6b5', '#b8cdc8', '#d7bfa6', '#cfc7b2', '#e3cbb4', '#c2d0b4', '#d8c5cf', '#e8d8bb'],
  office: ['#6b8ea8', '#8b8f9b', '#b09a7c', '#7d8a6e', '#78939e', '#9a8d9f', '#a38f79', '#8a9b85', '#6f8798', '#aba39a', '#8c8478', '#7d96a0'],
  'office-block': ['#5f7f99', '#7f8290', '#9b8a74', '#72806a', '#6d8a94', '#8a8196', '#96836f', '#7f927d', '#667e90', '#9c9790', '#827b70', '#748c98'],
  factory: ['#9a6a4f', '#8f8a7c', '#a3845d', '#94705d', '#8b8f84', '#a07d5c', '#87817a', '#997a67', '#858a7e', '#9d8664', '#8a766b', '#a08d72'],
  'factory-large': ['#8f6a55', '#84857e', '#987c5e', '#8c7465', '#80867f', '#96795f', '#7d7a74', '#8e7567', '#7b837a', '#93805f', '#82746c', '#95856f'],
  'factory-complex': ['#89644f', '#7c7f79', '#8e7458', '#82695c', '#767d77', '#8c7058', '#73716c', '#826b60', '#707a72', '#887558', '#786c66', '#8a7b67'],
};
const ROOFS = {
  house: ['#b04834', '#486a9e', '#56824a', '#8a5a35', '#a27a2f', '#7b4a6c', '#3f6f72', '#9e4f42'],
  apartment: ['#6f5d45', '#5d4038', '#575650', '#695d48', '#4f5d66', '#6e4f52', '#5a6348', '#6b5a4a'],
  'apartment-block': ['#5f5043', '#553c38', '#4d4f52', '#59503f', '#44545e', '#5e4348', '#4c5742', '#5b4d40'],
  shop: ['#6d4a32', '#3d5462', '#5c533d', '#6e5146', '#4f5c46', '#654552', '#49575e', '#6b5b3e'],
  office: ['#2e4658', '#3e414b', '#554635', '#394431', '#2f4a54', '#423a4e', '#4d4033', '#36463c'],
  'office-block': ['#274050', '#343843', '#4a3d30', '#323e2d', '#293f49', '#393244', '#44392e', '#2f3f36'],
  factory: ['#5c4a3f', '#4d4a44', '#5a4a36', '#51433b', '#464a43', '#564638', '#44413d', '#4f423a'],
  'factory-large': ['#51413a', '#44423d', '#4f4130', '#473b34', '#3e433c', '#4c3f33', '#3c3a36', '#463b34'],
  'factory-complex': ['#4a3b35', '#3e3d38', '#473b2d', '#413630', '#383e38', '#44392f', '#363531', '#40362f'],
};
const WINDOW_TINTS = ['#c9e9ff', '#ffe7b0', '#c2e5ff', '#d5efff', '#bfe8ff', '#e8f4ff', '#d8f3e6', '#ffe2c4', '#f7e7c2', '#cde4f7'];
const ACCENTS = ['#c0392b', '#2f66cf', '#3c9b4a', '#d0662c', '#f2c14e', '#8a5a9e', '#2b8a8a', '#7a3b2e', '#e05a7a', '#3a7d5c', '#b8860b', '#5c6bc0'];
const AWNING_PAIRS = [
  ['#c0392b', '#f3ead2'], ['#2f66cf', '#f3ead2'], ['#3c9b4a', '#f3ead2'], ['#d0662c', '#f8e9c9'],
  ['#8a5a9e', '#f3ead2'], ['#2b8a8a', '#f3ead2'], ['#b8860b', '#2b2a22'], ['#e05a7a', '#fff4e0'],
];
const DOORS = ['#5a3520', '#3c2b20', '#4e3322', '#432a1c', '#2f4f6f', '#5b2e3a', '#2d5a45', '#4a3222'];
const PIERS = ['#e6e0d0', '#c9d4dc', '#b9ad97', '#d8d0b6', '#aebdc4', '#d2c5b8', '#c4c0b2', '#e0d6c2'];
const STACKS = ['#8c8981', '#7a7770', '#928e84', '#817d75', '#6f6d68', '#98948a', '#85817a', '#77746c'];
const BANDS = ['#9d3528', '#3b6fb8', '#c7682e', '#3c8a52', '#8a5a9e', '#d1a12a', '#c44a4a', '#2b8a8a'];

const OFFSETS = Object.fromEntries(MAJOR_BUILDING_FAMILIES.map((f, i) => [f, i]));
const mod = (n, m) => ((n % m) + m) % m;

export function styleFor(family, variant = 0) {
  const fam = MAJOR_BUILDING_FAMILIES.includes(family) ? family : 'house';
  const v = mod(Math.trunc(Number(variant) || 0), BUILDING_VARIETIES);
  const off = OFFSETS[fam];
  const wall = WALLS[fam][v % 12];
  const roofList = ROOFS[fam];
  const roof = roofList[(Math.floor(v / 12) * 2 + (v % 3) + off) % roofList.length];
  const accent = ACCENTS[(v * 5 + off) % ACCENTS.length];
  const [awn, awn2] = AWNING_PAIRS[(v + off) % AWNING_PAIRS.length];
  const win = WINDOW_TINTS[(v * 3 + off) % WINDOW_TINTS.length];
  const style = {
    family: fam, variant: v, index: v,
    left: wall, right: shade(wall, -0.20), trim: shade(wall, 0.24),
    roof, roofDark: shade(roof, -0.16), roofLight: shade(roof, 0.16),
    win, window: win, pier: PIERS[(v * 2 + off) % PIERS.length],
    accent, sign: accent, awn, awn2,
    door: DOORS[(v + off * 2) % DOORS.length],
    stack: STACKS[(v + off) % STACKS.length], band: BANDS[(v * 3 + off) % BANDS.length],
    // Silhouette and feature switches, varied independently of color.
    shape: v % 4,
    layout: Math.floor(v / 4) % 6,
    floors: 2 + (v % 5),
    roofStyle: v % 4,
    twoStory: v % 6 === 5 || v % 7 === 2,
    hasDormer: v % 4 === 1 || v % 4 === 2,
    hasPorch: v % 3 === 0,
    hasBalcony: v % 3 !== 1,
    hasTower: v % 3 === 0,
    hasPool: v % 5 === 1,
    hasGarden: v % 4 === 2,
    hasTank: v % 2 === 0,
    hasSawtooth: v % 3 === 0,
    hasTwinStack: v % 2 === 1,
    hasSign: v % 3 !== 0,
    hasAnnex: v % 4 === 1,
    hasAdmin: v % 4 === 2,
    hasSolar: v % 8 === 6,
    hasFlags: v % 7 === 3,
    hasCafe: v % 7 === 2,
    hasFlowers: v % 5 === 0,
  };
  style.signature = `${fam}|${v}|${style.left}|${style.roof}|${style.win}|${style.accent}|${style.awn}|${style.roofStyle}|${style.floors}|${style.twoStory ? 1 : 0}|${style.hasDormer ? 1 : 0}|${style.hasPorch ? 1 : 0}|${style.hasBalcony ? 1 : 0}|${style.hasTower ? 1 : 0}|${style.hasPool ? 1 : 0}|${style.hasGarden ? 1 : 0}|${style.hasTank ? 1 : 0}|${style.hasSawtooth ? 1 : 0}|${style.hasTwinStack ? 1 : 0}|${style.hasSign ? 1 : 0}|${style.hasAnnex ? 1 : 0}|${style.hasAdmin ? 1 : 0}`;
  return style;
}

export function varietyTable(family) {
  return Array.from({ length: BUILDING_VARIETIES }, (_, v) => styleFor(family, v));
}
