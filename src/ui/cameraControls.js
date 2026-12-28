// Mouse, wheel and keyboard camera controls for the isometric canvas.
// Left-drag is reserved for building tools; right/middle-drag (or Shift+left)
// pans, the wheel zooms toward the cursor, and arrow/WASD keys pan as well.
import { MIN_ZOOM, MAX_ZOOM } from '../render/renderer.js';
export function initCameraControls({ canvas, renderer, statusCoords, onHover, isPanModifier }) {
  let panning = false;
  let panPointer = null;
  let lastX = 0, lastY = 0;
  let moved = 0;
  const pointers = new Map();
  let pinch = null;

  const local = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  function updateHover(ev) {
    const { x, y } = local(ev);
    const tile = renderer.tileAtScreen(x, y);
    renderer.hover = tile ? { x: tile.x, y: tile.y, w: 1, h: 1, valid: true } : null;
    if (statusCoords) {
      statusCoords.textContent = tile
        ? `TILE ${tile.x}, ${tile.y} · ELEV ${tile.elevation}`
        : '—';
    }
    onHover?.(tile ? { x: tile.x, y: tile.y, tile, screenX: x, screenY: y } : null);
    renderer.render();
  }

  function clearHover() {
    renderer.hover = null;
    if (statusCoords) statusCoords.textContent = '—';
    onHover?.(null);
    renderer.render();
  }

  const onPointerDown = (ev) => {
    const p0 = local(ev); pointers.set(ev.pointerId, p0);
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } };
      window.dispatchEvent(new CustomEvent('town:cancel-tool'));
      panning = false; canvas.classList.remove('panning');
      return;
    }
    const wantPan = ev.button === 1 || ev.button === 2 || (ev.button === 0 && isPanModifier?.());
    if (!wantPan) return;
    ev.preventDefault();
    panning = true;
    panPointer = ev.pointerId;
    const p = local(ev);
    lastX = p.x; lastY = p.y; moved = 0;
    canvas.setPointerCapture?.(ev.pointerId);
    canvas.classList.add('panning');
  };

  const onPointerMove = (ev) => {
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, local(ev));
    if (pinch && pointers.size >= 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const oldWorld = renderer.screenToWorld(pinch.mid.x, pinch.mid.y);
      renderer.camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, renderer.camera.zoom * dist / pinch.dist));
      renderer.camera.x = oldWorld.x - (mid.x - renderer.cssW / 2) / renderer.camera.zoom;
      renderer.camera.y = oldWorld.y - (mid.y - renderer.cssH / 2) / renderer.camera.zoom;
      renderer.clampCamera(); pinch = { dist, mid }; renderer.render();
      return;
    }
    if (panning && ev.pointerId === panPointer) {
      const p = local(ev);
      const dx = p.x - lastX, dy = p.y - lastY;
      lastX = p.x; lastY = p.y; moved += Math.abs(dx) + Math.abs(dy);
      renderer.panByScreen(dx, dy);
      renderer.hover = null;
      if (statusCoords) statusCoords.textContent = 'PANNING';
      return;
    }
    updateHover(ev);
  };

  const endPan = (ev) => {
    pointers.delete(ev.pointerId); if (pointers.size < 2) pinch = null;
    if (!panning || ev.pointerId !== panPointer) return;
    panning = false;
    canvas.releasePointerCapture?.(ev.pointerId);
    canvas.classList.remove('panning');
    if (ev.type === 'pointerup') updateHover(ev);
  };

  const onWheel = (ev) => {
    ev.preventDefault();
    const p = local(ev);
    const factor = Math.exp(-ev.deltaY * 0.0009);
    renderer.setZoom(renderer.camera.zoom * factor, p);
    updateHover(ev);
  };

  const onContextMenu = (ev) => ev.preventDefault();
  const onLeave = () => { if (!panning) clearHover(); };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endPan);
  canvas.addEventListener('pointercancel', endPan);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  // ---- Keyboard -----------------------------------------------------------
  function onKeyDown(ev) {
    const tag = (ev.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const step = 72 / renderer.camera.zoom;
    let handled = true;
    switch (ev.key) {
      case 'ArrowLeft': case 'a': case 'A': renderer.panByScreen(step, 0); break;
      case 'ArrowRight': case 'd': case 'D': renderer.panByScreen(-step, 0); break;
      case 'ArrowUp': case 'w': case 'W': renderer.panByScreen(0, step); break;
      case 'ArrowDown': case 's': case 'S': renderer.panByScreen(0, -step); break;
      case '+': case '=': renderer.setZoom(renderer.camera.zoom * 1.15); break;
      case '-': case '_': renderer.setZoom(renderer.camera.zoom / 1.15); break;
      case '[': renderer.rotate(-1); break;
      case ']': renderer.rotate(1); break;
      case 'Home': renderer.centerOn(renderer.terrain.center.x, renderer.terrain.center.y); break;
      default: handled = false;
    }
    if (handled) ev.preventDefault();
  }
  window.addEventListener('keydown', onKeyDown);
  const cancelTool = () => { if (renderer.preview) { renderer.preview = null; renderer.render(); } };
  window.addEventListener('town:cancel-tool', cancelTool);

  return {
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endPan);
      canvas.removeEventListener('pointercancel', endPan);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
    },
    isPanning: () => panning,
  };
}
