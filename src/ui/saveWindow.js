// Save / Load window: three manual slots, a separate autosave, and JSON
// exchange for sharing a town with another browser.
import { openModal, closeModal, button } from './modal.js';
import {
  SLOTS, AUTOSAVE_SLOT, listSlots, saveToSlot, loadFromSlot, deleteSlot,
  exportCity, importCity,
} from '../core/save.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const money = n => `${n < 0 ? '-$' : '$'}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;

export function openSaveWindow(layer, { getState, onLoad, onChanged, storage = globalThis.localStorage } = {}) {
  const wrap = el('div', 'save-window-body');
  const intro = el('p', 'dialog-intro', 'Keep three named towns, or rely on the autosave that updates every six months. Export JSON to carry a city to another browser.');
  const list = el('div', 'save-list');
  const status = el('div', 'save-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const io = el('div', 'save-io');
  const fileInput = el('input');
  fileInput.type = 'file'; fileInput.accept = 'application/json,.json'; fileInput.hidden = true;
  const exportBtn = button('Export City JSON', 'btn90', () => doExport());
  const importBtn = button('Import City JSON', 'btn90', () => fileInput.click());
  io.append(exportBtn, importBtn, fileInput);

  wrap.append(intro, list, status, io);

  const modal = openModal(layer, {
    title: 'Save / Load City',
    content: wrap,
    footer: button('Done', 'btn90 primary', () => closeModal()),
    className: 'save-dialog',
    width: 640, floating: true,
  });

  function setStatus(msg, isError = false) {
    status.textContent = msg;
    status.classList.toggle('error', isError);
  }

  function slotLabel(slot) {
    return slot === AUTOSAVE_SLOT ? 'Autosave' : `Slot ${slot.replace('slot', '')}`;
  }

  function render() {
    list.replaceChildren();
    for (const entry of listSlots(storage)) {
      const row = el('div', `save-row${entry.empty ? ' empty' : ''}`);
      row.dataset.slot = entry.slot;
      const meta = el('div', 'save-meta');
      meta.append(el('strong', '', slotLabel(entry.slot)));
      if (entry.empty) {
        meta.append(el('span', 'save-empty', entry.slot === AUTOSAVE_SLOT ? 'No autosave yet.' : 'Empty — ready for a town.'));
      } else {
        const m = entry.meta;
        meta.append(el('span', 'save-title', m.name || 'Unnamed town'));
        meta.append(el('span', 'save-detail', `${m.date || '—'} · Pop ${Number(m.population || 0).toLocaleString('en-US')} · ${money(m.money || 0)}`));
      }
      const actions = el('div', 'save-actions');
      if (SLOTS.includes(entry.slot)) {
        actions.append(button('Save', 'btn90 small-btn', () => doSave(entry.slot), { 'aria-label': `Save to ${slotLabel(entry.slot)}` }));
      }
      if (!entry.empty) {
        actions.append(button('Load', 'btn90 small-btn primary', () => doLoad(entry.slot), { 'aria-label': `Load ${slotLabel(entry.slot)}` }));
      }
      if (SLOTS.includes(entry.slot) && !entry.empty) {
        actions.append(button('Delete', 'btn90 small-btn danger', () => doDelete(entry.slot), { 'aria-label': `Delete ${slotLabel(entry.slot)}` }));
      }
      row.append(meta, actions);
      list.append(row);
    }
  }

  function doSave(slot) {
    const res = saveToSlot(storage, slot, getState());
    if (!res.ok) { setStatus(res.error, true); return; }
    render();
    setStatus(`Saved “${res.meta.name}” to ${slotLabel(slot)}.`);
    onChanged?.();
  }

  function doLoad(slot) {
    const res = loadFromSlot(storage, slot);
    if (!res.ok) { setStatus(res.error, true); return; }
    closeModal();
    onLoad?.(res.state, { slot });
  }

  function doDelete(slot) {
    deleteSlot(storage, slot);
    render();
    setStatus(`${slotLabel(slot)} cleared.`);
    onChanged?.();
  }

  function doExport() {
    try {
      const state = getState();
      const text = exportCity(state);
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = el('a');
      a.href = url;
      a.download = `town-sim-${String(state.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setStatus(`Exported ${a.download}.`);
    } catch (err) {
      setStatus(`Export failed: ${err.message}`, true);
    }
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = importCity(text);
      if (!res.ok) { setStatus(res.error, true); fileInput.value = ''; return; }
      closeModal();
      onLoad?.(res.state, { slot: 'import' });
    } catch (err) {
      setStatus(`Import failed: ${err.message}`, true);
    } finally {
      fileInput.value = '';
    }
  });

  render();
  return modal;
}
