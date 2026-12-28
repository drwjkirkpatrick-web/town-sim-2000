// Isometric projection maths for a 2:1 dimetric world.
// Grid axes: x runs "south-east" on screen, y runs "south-west". The model
// always stores source-grid coordinates; view rotation is applied only here.
//
//   screenX = (u - v) * HALF_W
//   screenY = (u + v) * HALF_H - elevation * ELEV_H
// where (u,v) = rotateGrid(x,y,size,rot).

// 96x48 tiles (1.5x the original 64x32 density) keep the Blender art crisp:
// the sprite pack is rendered at the same 96px tile width.
export const TILE_W = 96;
export const TILE_H = 48;
export const HALF_W = TILE_W / 2;
export const HALF_H = TILE_H / 2;
export const ELEV_H = 12;
export const TILE_SCALE = TILE_W / 64; // scale factor for 64px-basis detail art
export const MAX_ELEV = 7;

export function rotateGrid(x, y, size, rot = 0) {
  switch (((rot % 4) + 4) % 4) {
    case 1: return [size - 1 - y, x];
    case 2: return [size - 1 - x, size - 1 - y];
    case 3: return [y, size - 1 - x];
    default: return [x, y];
  }
}

export function invRotateGrid(u, v, size, rot = 0) {
  switch (((rot % 4) + 4) % 4) {
    case 1: return [v, size - 1 - u];
    case 2: return [size - 1 - u, size - 1 - v];
    case 3: return [size - 1 - v, u];
    default: return [u, v];
  }
}

// Project fractional rotated-grid coordinates. Used for tile centres,
// footprint midpoints and smooth things like vehicles on road segments.
export function projectUV(u, v, elevation = 0) {
  return { x: (u - v) * HALF_W, y: (u + v) * HALF_H - elevation * ELEV_H };
}

export function tileToScreen(x, y, { size, rot = 0, elevation = 0 } = {}) {
  const [u, v] = rotateGrid(x, y, size, rot);
  return projectUV(u, v, elevation);
}

// Rounded ground-plane inverse (elevation 0). Useful for tests and rough UI.
export function screenToTile(worldX, worldY, { size, rot = 0 } = {}) {
  const u = Math.round(worldY / TILE_H + worldX / TILE_W);
  const v = Math.round(worldY / TILE_H - worldX / TILE_W);
  const [x, y] = invRotateGrid(u, v, size, rot);
  return { x, y, u, v };
}

// True when a world-space point lies inside the top diamond of a tile.
export function pointInTile(worldX, worldY, x, y, opts) {
  const c = tileToScreen(x, y, opts);
  return Math.abs(worldX - c.x) / HALF_W + Math.abs(worldY - c.y) / HALF_H <= 1;
}

// Pick the visible tile top under a world-space point. We start from the
// ground-plane guess and inspect a neighbourhood; elevation lifts tile tops up
// the screen, which is why a naive single inverse is not enough on cliffs.
export function pickTile(worldX, worldY, { size, rot = 0, elevationAt = () => 0, radius = 5 } = {}) {
  const guess = screenToTile(worldX, worldY, { size, rot });
  let best = null;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = guess.x + dx;
      const y = guess.y + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const elev = elevationAt(x, y) || 0;
      if (!pointInTile(worldX, worldY, x, y, { size, rot, elevation: elev })) continue;
      const [u, v] = rotateGrid(x, y, size, rot);
      const depth = u + v;
      if (!best || depth > best.depth) best = { x, y, u, v, elevation: elev, depth };
    }
  }
  return best;
}

// Four corners of a single tile's top face, in clockwise order from the top.
export function tilePolygon(x, y, opts = {}) {
  const c = tileToScreen(x, y, opts);
  return [
    { x: c.x, y: c.y - HALF_H },
    { x: c.x + HALF_W, y: c.y },
    { x: c.x, y: c.y + HALF_H },
    { x: c.x - HALF_W, y: c.y },
  ];
}

// Bounds of a rectangular footprint after rotation. The rotated footprint is
// still an axis-aligned rectangle in (u,v) space, so we only need its extents.
export function footprintUV(x, y, w, h, size, rot = 0) {
  const cells = [
    rotateGrid(x, y, size, rot),
    rotateGrid(x + w - 1, y, size, rot),
    rotateGrid(x, y + h - 1, size, rot),
    rotateGrid(x + w - 1, y + h - 1, size, rot),
  ];
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [u, v] of cells) {
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  return { minU, maxU, minV, maxV };
}

// Centre (world-space, elevation applied) of a footprint, plus its 2:1 diamond.
export function footprintGeometry(x, y, w, h, { size, rot = 0, elevation = 0 } = {}) {
  const { minU, maxU, minV, maxV } = footprintUV(x, y, w, h, size, rot);
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  const center = projectUV(cu, cv, elevation);
  const halfW = ((maxU - minU) + (maxV - minV) + 2) * HALF_W / 2;
  const halfH = ((maxU - minU) + (maxV - minV) + 2) * HALF_H / 2;
  return {
    center, cu, cv, minU, maxU, minV, maxV,
    polygon: [
      { x: center.x, y: center.y - halfH },
      { x: center.x + halfW, y: center.y },
      { x: center.x, y: center.y + halfH },
      { x: center.x - halfW, y: center.y },
    ],
  };
}

// 8 neighbours, used by growth and service checks. Names assume source grid.
export const NEIGHBORS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const NEIGHBORS8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export function inBounds(x, y, size) {
  return x >= 0 && y >= 0 && x < size && y < size;
}
