// Left-mouse drag controller for building tools. Right/middle/Shift drags are
// left to cameraControls, so building and panning never fight each other.
import { planCells, previewCost, footprintCells, footprintValid } from '../core/placement.js';

export function initToolController({ canvas, renderer, getState, getUiState, onApply, onPreview }) {
  let drag = null;

  const local = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const tileAtEvent = (ev) => {
    const p = local(ev);
    return renderer.tileAtScreen(p.x, p.y);
  };

  function refreshPreview(endTile) {
    if (!drag) return;
    const state = getState();
    const ui = getUiState();
    let cells, cost, valid;
    if (ui?.footprint) {
      cells = footprintCells(endTile, ui.footprint.w, ui.footprint.h);
      cost = Number(ui.fixedCost) || 0;
      valid = footprintValid(state, cells) && cost <= state.money && (!ui.validator || !!ui.validator(state, endTile));
    } else {
      cells = planCells(drag.tool, drag.start, endTile);
      cost = previewCost(state, drag.tool, cells, { dense: drag.dense });
      valid = cost <= state.money;
    }
    const info = {
      tool: drag.tool, cells: cells.length, cost, affordable: valid,
      start: drag.start, end: { x: endTile.x, y: endTile.y },
      anchor: { x: endTile.x, y: endTile.y },
    };
    renderer.preview = { cells, tool: drag.tool, valid };
    onPreview?.(info);
    renderer.render();
  }

  function onPointerDown(ev) {
    if (ev.button !== 0 || ev.shiftKey || ev.altKey) return;
    const ui = getUiState();
    if (!ui || ui.tool === 'pointer') return;
    const hit = tileAtEvent(ev);
    if (!hit) return;
    ev.preventDefault();
    drag = {
      pointerId: ev.pointerId, tool: ui.tool, dense: !!ui.dense,
      start: { x: hit.x, y: hit.y }, last: { x: hit.x, y: hit.y },
    };
    canvas.setPointerCapture?.(ev.pointerId);
    canvas.classList.add('dragging-tool');
    renderer.hover = null;
    refreshPreview(drag.start);
  }

  function onPointerMove(ev) {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const hit = tileAtEvent(ev);
    if (!hit) return;
    if (hit.x === drag.last.x && hit.y === drag.last.y) return;
    drag.last = { x: hit.x, y: hit.y };
    refreshPreview(drag.last);
  }

  function finish(ev, cancelled = false) {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    canvas.releasePointerCapture?.(ev.pointerId);
    canvas.classList.remove('dragging-tool');
    renderer.preview = null;
    if (!cancelled) onApply?.({ tool: d.tool, start: d.start, end: d.last, dense: d.dense, anchor: getUiState()?.footprint ? { x: d.last.x, y: d.last.y } : null });
    renderer.render();
  }

  const onUp = (ev) => finish(ev, false);
  const onCancel = (ev) => finish(ev, true);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);

  return {
    isDragging: () => !!drag,
    cancel() {
      if (!drag) return;
      drag = null; renderer.preview = null; canvas.classList.remove('dragging-tool'); renderer.render();
    },
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
    },
  };
}
