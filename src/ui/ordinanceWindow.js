// Ordinance window: grouped council programs with live monthly costs.
import { openModal, closeModal, button } from './modal.js';
import { ORDINANCES, ORDINANCE_CATEGORIES, ordinanceCost, setOrdinance, getOrdinanceSummary } from '../core/ordinances.js';

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
const signed = n => { const v = Math.round(n); return `${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString('en-US')}`; };

export function openOrdinanceWindow(layer, { getState, onChange } = {}) {
  const wrap = el('div', 'ord-body');
  const intro = el('p', 'dialog-intro', 'The city council can enact any of these programs. Each one costs or earns money every month and nudges the town in a visible direction.');
  const list = el('div', 'ord-list');
  const summary = el('div', 'ord-summary');
  wrap.append(intro, list, summary);

  const modal = openModal(layer, {
    title: 'City Ordinances', content: wrap, className: 'ordinance-dialog', width: 660, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });

  function refresh() {
    const state = getState();
    list.replaceChildren();
    for (const cat of ORDINANCE_CATEGORIES) {
      const items = ORDINANCES.filter(o => o.category === cat);
      if (!items.length) continue;
      const sec = el('section', 'ord-category');
      sec.append(el('h4', 'ord-cat-title', cat));
      for (const o of items) {
        const row = el('label', 'ord-row');
        row.dataset.ord = o.id;
        const cb = document.createElement('input');
        cb.type = 'checkbox'; cb.checked = !!state.ordinances?.[o.id]; cb.dataset.ord = o.id;
        cb.setAttribute('aria-label', o.name);
        cb.addEventListener('change', () => {
          setOrdinance(state, o.id, cb.checked);
          refresh();
          onChange?.();
        });
        const text = el('span', 'ord-text');
        text.append(el('strong', '', o.name), el('small', '', `${o.desc} ${o.effect}.`));
        const cost = ordinanceCost(state, o.id);
        const costEl = el('span', `ord-cost ${cost >= 0 ? 'rev' : 'exp'}`, signed(cost));
        row.append(cb, text, costEl);
        sec.append(row);
      }
      list.append(sec);
    }
    const sum = getOrdinanceSummary(state);
    summary.replaceChildren();
    summary.append(el('strong', '', `MONTHLY NET: ${signed(sum.net)}`), el('span', '', `  ·  ANNUAL: ${signed(sum.net * 12)}`), el('small', '', `  ·  ${sum.active.length} active`));
    summary.classList.toggle('rev', sum.net >= 0);
  }
  refresh();
  return modal;
}
