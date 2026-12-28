// City Hall panel: approval meter + the four advisors.
import { openModal, closeModal, button } from './modal.js';
import { advisorNotes, approvalMood, computeApproval } from '../core/approval.js';

const AVATAR_COLORS = ['#1f3f8f', '#1d6b36', '#8a5b00', '#7a2a55'];
const initials = role => role.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

export function openCityHall(layer, { getState, onChange } = {}) {
  const state = getState();
  computeApproval(state);
  const wrap = document.createElement('div');
  wrap.className = 'hall-body';
  const top = document.createElement('div');
  top.className = 'hall-top';
  const mood = approvalMood(state.stats.approval);
  const meter = document.createElement('div');
  meter.className = 'hall-meter';
  const fill = document.createElement('div'); fill.className = `hall-meter-fill ${mood.tone}`; fill.style.width = `${state.stats.approval}%`;
  meter.append(fill);
  const readout = document.createElement('div'); readout.className = 'hall-readout';
  readout.append(Object.assign(document.createElement('strong'), { textContent: `${state.stats.approval}%` }), Object.assign(document.createElement('span'), { textContent: `Mayor's approval — ${mood.label}` }));
  top.append(readout, meter);
  const intro = document.createElement('p'); intro.className = 'dialog-intro';
  intro.textContent = 'Your department heads report on the town. Fix their lowest complaint first and the polls usually follow.';
  const grid = document.createElement('div'); grid.className = 'hall-advisors';
  const notes = advisorNotes(state);
  notes.forEach((n, i) => {
    const card = document.createElement('div'); card.className = `hall-card tone-${n.tone}`; card.dataset.advisor = n.role;
    const av = document.createElement('div'); av.className = 'hall-avatar'; av.style.background = AVATAR_COLORS[i % AVATAR_COLORS.length]; av.textContent = initials(n.role);
    const txt = document.createElement('div'); txt.className = 'hall-text';
    txt.append(Object.assign(document.createElement('strong'), { textContent: n.role }), Object.assign(document.createElement('p'), { textContent: n.text }));
    card.append(av, txt);
    grid.append(card);
  });
  wrap.append(top, intro, grid);
  return openModal(layer, {
    title: `City Hall — ${state.name}`, content: wrap, className: 'hall-dialog', width: 620, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });
}
