// Pure helpers for floating desktop windows (tested without a DOM).
export function clampWindowPosition(x, y, w, h, bounds = {}) {
  const bw = bounds.width ?? 1024, bh = bounds.height ?? 768;
  const margin = 8;
  const nx = Math.max(margin, Math.min(bw - w - margin, x));
  const ny = Math.max(0, Math.min(bh - Math.min(h, 40) - margin, y));
  return { x: Math.round(nx), y: Math.round(ny) };
}

export function cascadePosition(index, w, bounds = {}, baseTop = 36, step = 26) {
  const bw = bounds.width ?? 1024;
  const x = Math.round((bw - w) / 2 + ((index % 5) - 2) * step);
  const y = baseTop + (index % 6) * step;
  return clampWindowPosition(x, y, w, 320, bounds);
}
