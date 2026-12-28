// Optional rendered-art pack: polished Blender sprites from sprites/.
// loadRenderAssets() fetches sprites/manifest.json plus the PNGs; when the
// pack is present the renderer swaps the renders in for the matching
// procedural art (tiles: grass/water/beach, all 24 tree species, all 23
// building kinds). When the fetch fails (offline, file://, missing folder)
// everything keeps drawing procedurally, so the game runs either way.
//
// Assets are plain PNGs keyed by item id ('tile-grass', 'tree-valley-oak',
// 'building-house', ...). Anchors come from the manifest (ax/ay = where the
// footprint centre / trunk base lands in the sprite, in game pixels).

const registry = { tiles: new Map(), trees: new Map(), buildings: new Map(), ready: false };

export function getRenderAsset(bucket, id) {
  if (!registry.ready) return null;
  const map = registry[bucket];
  return (map && map.get(id)) || null;
}

export function renderAssetsReady() {
  return registry.ready;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function loadRenderAssets(base = 'sprites/') {
  if (registry.ready) return true;
  let manifest = null;
  try {
    const res = await fetch(base + 'manifest.json');
    if (!res.ok) return false;
    manifest = await res.json();
  } catch {
    return false;
  }
  const ids = Object.keys(manifest).filter((id) => manifest[id] && manifest[id].ok);
  if (!ids.length) return false;
  const loaded = await Promise.all(ids.map(async (id) => {
    const meta = manifest[id];
    const img = await loadImage(base + id + '.png');
    if (!img) return null;
    return [id, {
      img,
      w: img.width,
      h: img.height,
      ax: typeof meta.ax === 'number' ? meta.ax : Math.round(img.width / 2),
      ay: typeof meta.ay === 'number' ? meta.ay : img.height,
    }];
  }));
  for (const pair of loaded) {
    if (!pair) continue;
    const [id, asset] = pair;
    if (id.startsWith('tile-')) registry.tiles.set(id, asset);
    else if (id.startsWith('tree-')) registry.trees.set(id, asset);
    else if (id.startsWith('building-')) registry.buildings.set(id, asset);
  }
  registry.ready = registry.tiles.size + registry.trees.size + registry.buildings.size > 0;
  return registry.ready;
}
