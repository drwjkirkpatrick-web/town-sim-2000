// Mayor's Handbook floating checklist.
import { openModal, closeModal, button } from './modal.js';
import { TUTORIAL_STEPS, tutorialDone, progress, updateTutorial } from '../core/tutorial.js';

export function openHandbook(layer, { getState, onChange } = {}) {
  const wrap = document.createElement('div'); wrap.className = 'handbook-body';
  const intro = document.createElement('p'); intro.className = 'dialog-intro';
  intro.textContent = 'A short checklist for a healthy first town. Steps tick themselves off as you play — there is no penalty for ignoring them.';
  const bar = document.createElement('div'); bar.className = 'handbook-progress';
  const fill = document.createElement('div'); fill.className = 'handbook-fill'; bar.append(fill);
  const label = document.createElement('div'); label.className = 'handbook-label';
  const list = document.createElement('div'); list.className = 'handbook-list';
  wrap.append(intro, label, bar, list);

  function refresh() {
    const state = getState();
    updateTutorial(state);
    const p = progress(state);
    fill.style.width = `${p.pct}%`;
    label.textContent = `${p.done} of ${p.total} steps complete — ${p.complete ? 'Town hall salutes you!' : 'keep going, Mayor.'}`;
    list.replaceChildren();
    for (const st of TUTORIAL_STEPS) {
      const done = tutorialDone(state, st.id);
      const row = document.createElement('div'); row.className = `handbook-row${done ? ' done' : ''}`; row.dataset.step = st.id;
      const box = document.createElement('span'); box.className = 'handbook-box'; box.textContent = done ? '✓' : '';
      const txt = document.createElement('div');
      txt.append(Object.assign(document.createElement('strong'), { textContent: st.label }), Object.assign(document.createElement('small'), { textContent: st.hint }));
      row.append(box, txt); list.append(row);
    }
  }
  refresh();
  return openModal(layer, { title: "Mayor's Handbook", content: wrap, className: 'handbook-dialog', width: 500, floating: true, footer: button('Done', 'btn90 primary', () => closeModal()) });
}
