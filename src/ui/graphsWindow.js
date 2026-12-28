// Graph window with tabs and a canvas line chart.
import { openModal, closeModal, button } from './modal.js';
import { GRAPH_TABS, seriesFor, valueBounds } from '../core/history.js';

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

export function drawGraph(canvas, history, tabId) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#f1ead4'; ctx.fillRect(0, 0, W, H);
  const tab = GRAPH_TABS.find(t => t.id === tabId) || GRAPH_TABS[0];
  if (!history.length) {
    ctx.fillStyle = '#5a5446'; ctx.font = '13px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('No history yet — let the simulation run a few months.', W / 2, H / 2);
    return;
  }
  const padL = 54, padR = 14, padT = 16, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const series = tab.multi ? tab.multi.map(([name, color, get]) => ({ name, color, vals: history.map(get) })) : [{ name: tab.label, color: tab.color, vals: history.map(tab.get) }];
  const all = series.flatMap(s => s.vals);
  const bound = valueBounds(all, { zeroBase: tab.id !== 'rci' });
  const min = bound.min, max = bound.max;
  // grid + y labels
  ctx.strokeStyle = '#c9bfa5'; ctx.lineWidth = 1; ctx.fillStyle = '#4a4438'; ctx.font = '10px monospace'; ctx.textAlign = 'right';
  for (let g = 0; g <= 4; g++) {
    const y = padT + (plotH * g) / 4;
    ctx.beginPath(); ctx.moveTo(padL, y + 0.5); ctx.lineTo(W - padR, y + 0.5); ctx.stroke();
    const val = max - ((max - min) * g) / 4;
    ctx.fillText(Math.abs(val) >= 1000 ? Math.round(val).toLocaleString('en-US') : Math.round(val * 10) / 10, padL - 6, y + 3);
  }
  // x labels: first and last month
  ctx.textAlign = 'left'; ctx.fillText(history[0].monthIndex + ' mo', padL, H - 8);
  ctx.textAlign = 'right'; ctx.fillText(history[history.length - 1].monthIndex + ' mo', W - padR, H - 8);
  const n = history.length;
  const px = i => padL + (n === 1 ? plotW / 2 : (plotW * i) / (n - 1));
  const py = v => padT + plotH - ((v - min) / (max - min)) * plotH;
  for (const s of series) {
    ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.beginPath();
    s.vals.forEach((v, i) => { const x = px(i), y = py(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.fillStyle = s.color;
    const lx = px(n - 1), ly = py(s.vals[n - 1]);
    ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
  }
  // legend
  ctx.textAlign = 'left'; ctx.font = '700 10px sans-serif';
  let lx = padL;
  for (const s of series) {
    ctx.fillStyle = s.color; ctx.fillRect(lx, 4, 10, 4);
    ctx.fillStyle = '#2b261d'; ctx.fillText(`${s.name}: ${Math.abs(s.vals[n - 1]) >= 1000 ? Math.round(s.vals[n - 1]).toLocaleString('en-US') : s.vals[n - 1]}`, lx + 14, 10);
    lx += 98;
  }
}

export function openGraphsWindow(layer, { getState } = {}) {
  const state = getState();
  const history = state.history || [];
  const wrap = el('div', 'graphs-body');
  const tabs = el('div', 'graph-tabs');
  const canvas = document.createElement('canvas'); canvas.className = 'graph-canvas'; canvas.width = 620; canvas.height = 300;
  let current = 'population';
  const buttons = [];
  for (const tab of GRAPH_TABS) {
    const b = button(tab.label, 'btn90 graph-tab', () => select(tab.id), { dataset: { tab: tab.id } });
    if (tab.id === current) b.classList.add('active');
    buttons.push({ b, id: tab.id }); tabs.append(b);
  }
  const note = el('p', 'graph-note', `${history.length} monthly sample${history.length === 1 ? '' : 's'} recorded (up to 120). The chart updates as the town runs.`);
  wrap.append(tabs, canvas, note);
  function select(id) {
    current = id;
    for (const { b, id: tid } of buttons) b.classList.toggle('active', tid === id);
    drawGraph(canvas, history, id);
  }
  select(current);
  return openModal(layer, { title: 'City Graphs', content: wrap, className: 'graphs-dialog', width: 680, floating: true, footer: button('Done', 'btn90 primary', () => closeModal()) });
}
