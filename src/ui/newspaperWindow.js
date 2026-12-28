// The Town Crier reader: newsprint modal with archive selector.
import { openModal, closeModal, button } from './modal.js';
import { ensureIssue, MASTHEAD } from '../core/newspaper.js';

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
const money = n => `${n < 0 ? '-$' : '$'}${Math.abs(Math.round(n || 0)).toLocaleString('en-US')}`;

export function openNewspaperWindow(layer, { getState, archive = false } = {}) {
  const state = getState();
  ensureIssue(state);
  const issues = state.newspaper.issues;
  let current = issues[issues.length - 1];
  const wrap = el('div', 'paper-wrap');
  const toolbar = el('div', 'paper-toolbar');
  const label = el('label', 'paper-archive-label', 'Edition:');
  const select = document.createElement('select');
  select.className = 'paper-select'; select.id = 'paper-edition';
  select.setAttribute('aria-label', 'Choose newspaper edition');
  for (const it of issues) {
    const opt = document.createElement('option'); opt.value = String(it.id);
    opt.textContent = `${it.date} — ${it.headline}${it.reason === 'extra' ? ' (EXTRA)' : ''}`;
    select.append(opt);
  }
  select.value = String(current.id);
  label.append(select); toolbar.append(label);
  wrap.append(toolbar);

  const paper = el('article', 'newspaper');
  wrap.append(paper);

  function render(it) {
    current = it;
    state.newspaper.lastRead = it.id;
    paper.replaceChildren();
    const top = el('div', 'paper-topline');
    top.append(el('span', '', `VOL. ${Math.max(1, it.id)}`), el('span', '', it.date), el('span', '', 'PRICE 25¢'));
    paper.append(top);
    paper.append(el('h1', 'paper-masthead', MASTHEAD));
    paper.append(el('div', 'paper-rule'));
    paper.append(el('div', 'paper-dateline', `${it.city.toUpperCase()} · ${it.date} · ${it.reason === 'extra' ? 'EXTRA EDITION' : 'MORNING EDITION'}`));
    const h = el('h2', 'paper-headline', it.headline); paper.append(h);
    paper.append(el('p', 'paper-deck', it.deck));
    const lead = el('div', 'paper-lead');
    const p1 = el('p', '', it.lead); p1.prepend(Object.assign(document.createElement('span'), { className: 'paper-dropcap', textContent: (it.lead || 'T')[0] }));
    const p2 = el('p', '', `By our civic desk. Figures released this month put the population at ${it.snapshot.population.toLocaleString('en-US')}, with ${it.snapshot.jobs.toLocaleString('en-US')} jobs and ${money(it.snapshot.money)} in the city treasury. Approval of the mayor stands at ${it.snapshot.approval}%.`);
    lead.append(p1, p2);
    paper.append(lead);
    const lower = el('div', 'paper-lower');
    const briefs = el('div', 'paper-briefs');
    briefs.append(el('h3', '', 'AROUND TOWN'));
    for (const b of it.briefs) {
      const blk = el('div', 'paper-brief');
      blk.append(el('strong', '', b.head), el('p', '', b.text));
      briefs.append(blk);
    }
    const advice = el('aside', 'paper-advice');
    advice.append(el('h3', '', it.advice.column), el('p', '', it.advice.text));
    advice.append(el('div', 'paper-seal', '★'));
    lower.append(briefs, advice);
    paper.append(lower);
    paper.append(el('div', 'paper-footer', 'The Town Crier · printed on recycled pixels · all the news that fits the grid'));
  }
  render(current);
  select.addEventListener('change', () => {
    const it = issues.find(x => String(x.id) === select.value);
    if (it) render(it);
  });

  const modal = openModal(layer, {
    title: 'The Town Crier', content: wrap, className: 'newspaper-dialog', width: 760, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });
  if (archive) requestAnimationFrame(() => select.focus());
  return modal;
}
