// Sound & Display options.
import { openModal, closeModal, button } from './modal.js';

export function openOptionsWindow(layer, { sound, getState, onChange } = {}) {
  const wrap = document.createElement('div'); wrap.className = 'options-body';
  const state = getState();
  function toggleRow(label, desc, checked, onToggle) {
    const row = document.createElement('label'); row.className = 'option-row';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!checked;
    cb.addEventListener('change', () => { onToggle(cb.checked); });
    const txt = document.createElement('span');
    txt.append(Object.assign(document.createElement('strong'), { textContent: label }), Object.assign(document.createElement('small'), { textContent: desc }));
    row.append(cb, txt); return row;
  }
  wrap.append(
    toggleRow('Master sound', 'Unlocks after your first click or key press.', sound?.prefs.master ?? true, (v) => sound?.setMaster(v)),
    toggleRow('Sound effects', 'Clicks, construction thuds, cash chimes and sirens.', sound?.prefs.sfx ?? true, (v) => sound?.setSfx(v)),
    toggleRow('Music desk', 'A mellow, slow synthesized pad. Off by default.', sound?.prefs.music ?? false, (v) => sound?.setMusic(v)),
    toggleRow('Day / night cycle', 'Slow ambient light shift over the city.', state?.flags?.dayNight !== false, (v) => { if (state) { state.flags = state.flags || {}; state.flags.dayNight = v; onChange?.(); } }),
    toggleRow('Auto-budget', 'Reserved for future automatic fiscal tuning.', !!state?.flags?.autobudget, (v) => { if (state) { state.flags = state.flags || {}; state.flags.autobudget = v; onChange?.(); } }),
  );
  const hint = document.createElement('p'); hint.className = 'fine'; hint.textContent = 'Sound preferences are saved in this browser. Music and sound effects play only after a user gesture.';
  wrap.append(hint);
  return openModal(layer, { title: 'Sound & Display', content: wrap, className: 'options-dialog', width: 470, floating: true, footer: button('Done', 'btn90 primary', () => closeModal()) });
}
