// Budget window: tax steppers, department funding, ledger, bonds.
import { openModal, closeModal, button } from './modal.js';
import { projectBudget, projectedYearEnd, issueBond, repayBond, bondInterest, setTaxRate, setFunding, yearOf } from '../core/budget.js';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const money = n => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '-$' : '$'}${Math.abs(v).toLocaleString('en-US')}`; };

export function openBudgetWindow(layer, { getState, onChange } = {}) {
  const state0 = getState();
  const wrap = el('div', 'budget-body');
  const top = el('div', 'budget-summary');
  const ledger = el('div', 'budget-ledger');
  const taxRow = el('div', 'budget-taxes');
  const fundingBox = el('div', 'budget-funding');
  const bondsBox = el('div', 'budget-bonds');
  const notice = el('div', 'budget-notice');
  notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite');
  wrap.append(top, taxRow, ledger, fundingBox, bondsBox, notice);

  const modal = openModal(layer, {
    title: `Budget — ${state0.name}`, content: wrap, className: 'budget-dialog', width: 740, floating: true,
    footer: button('Done', 'btn90 primary', () => closeModal()),
  });

  function ledgerRow(label, ytd, monthly, cls = '') {
    const row = el('div', `ledger-row ${cls}`.trim());
    row.append(el('span', 'ledger-label', label), el('span', 'ledger-num', money(ytd)), el('span', 'ledger-num', money(monthly)));
    return row;
  }

  function refresh() {
    const state = getState();
    const p = projectBudget(state);
    const ytd = state.finance?.ytd || { revenue: {}, expenses: {}, net: 0 };
    top.replaceChildren();
    const stat = (label, value, cls = '') => { const c = el('div', `budget-stat ${cls}`.trim()); c.append(el('span', 'budget-stat-label', label), el('strong', '', value)); return c; };
    top.append(stat('CURRENT FUNDS', money(state.money)), stat('THIS MONTH', money(p.net), p.net >= 0 ? 'good' : 'bad'), stat('YEAR-TO-DATE', money(ytd.net || 0), (ytd.net || 0) >= 0 ? 'good' : 'bad'), stat('END OF YEAR EST.', money(projectedYearEnd(state))));

    // Tax steppers
    taxRow.replaceChildren();
    taxRow.append(el('div', 'budget-section-title', 'PROPERTY TAX RATES (0–20%)'));
    const taxes = el('div', 'tax-steppers');
    for (const [sector, label] of [['R', 'Residential'], ['C', 'Commercial'], ['I', 'Industrial']]) {
      const box = el('div', 'tax-stepper'); box.dataset.sector = sector;
      box.append(el('span', 'tax-name', label));
      const minus = button('−', 'btn90 tiny-btn', () => { setTaxRate(state, sector, (state.taxRates?.[sector] ?? 7) - 1); afterChange(); });
      minus.setAttribute('aria-label', `Lower ${label} tax`);
      const val = el('strong', 'tax-value', `${state.taxRates?.[sector] ?? 7}%`);
      const plus = button('+', 'btn90 tiny-btn', () => { setTaxRate(state, sector, (state.taxRates?.[sector] ?? 7) + 1); afterChange(); });
      plus.setAttribute('aria-label', `Raise ${label} tax`);
      box.append(minus, val, plus);
      taxes.append(box);
    }
    taxRow.append(taxes);

    // Ledger
    ledger.replaceChildren();
    const head = el('div', 'ledger-row ledger-head');
    head.append(el('span', 'ledger-label', `${yearOf(state)} BUDGET`), el('span', 'ledger-num', 'YEAR TO DATE'), el('span', 'ledger-num', 'THIS MONTH'));
    ledger.append(head);
    ledger.append(ledgerRow('Property Taxes — Residential', ytd.revenue?.R ?? 0, p.revenue.R, 'revenue'));
    ledger.append(ledgerRow('Property Taxes — Commercial', ytd.revenue?.C ?? 0, p.revenue.C, 'revenue'));
    ledger.append(ledgerRow('Property Taxes — Industrial', ytd.revenue?.I ?? 0, p.revenue.I, 'revenue'));
    ledger.append(ledgerRow('Ordinances & Licenses', ytd.revenue?.ordinance ?? 0, p.revenue.ordinance, 'revenue'));
    ledger.append(ledgerRow('TOTAL REVENUE', ytd.revenue?.total ?? 0, p.revenue.total, 'total revenue'));
    ledger.append(ledgerRow('Police Department', -(ytd.expenses?.police ?? 0), -p.expenses.police));
    ledger.append(ledgerRow('Fire Department', -(ytd.expenses?.fire ?? 0), -p.expenses.fire));
    ledger.append(ledgerRow('Health & Welfare', -(ytd.expenses?.health ?? 0), -p.expenses.health));
    ledger.append(ledgerRow('Education', -(ytd.expenses?.education ?? 0), -p.expenses.education));
    ledger.append(ledgerRow('Transit Authority', -(ytd.expenses?.transit ?? 0), -p.expenses.transit));
    ledger.append(ledgerRow('Parks & Recreation', -(ytd.expenses?.parks ?? 0), -p.expenses.parks));
    ledger.append(ledgerRow('Utilities', -(ytd.expenses?.utilities ?? 0), -p.expenses.utilities));
    ledger.append(ledgerRow('Streets, Rail & Mains', -(ytd.expenses?.infrastructure ?? 0), -p.expenses.infrastructure));
    ledger.append(ledgerRow('Bond Interest', -(ytd.expenses?.bondInterest ?? 0), -p.expenses.bondInterest));
    ledger.append(ledgerRow('City Ordinances', -(ytd.expenses?.ordinance ?? 0), -p.expenses.ordinance));
    ledger.append(ledgerRow('TOTAL EXPENSES', -(ytd.expenses?.total ?? 0), -p.expenses.total, 'total'));
    ledger.append(ledgerRow('NET CASHFLOW', ytd.net ?? 0, p.net, 'net'));

    // Funding sliders
    fundingBox.replaceChildren();
    fundingBox.append(el('div', 'budget-section-title', 'DEPARTMENT FUNDING'));
    const fGrid = el('div', 'funding-grid');
    for (const [dept, label] of [['police', 'Police'], ['fire', 'Fire'], ['health', 'Health'], ['education', 'Schools'], ['transit', 'Transit']]) {
      const row = el('label', 'funding-row'); row.dataset.dept = dept;
      row.append(el('span', 'funding-name', label));
      const input = document.createElement('input');
      input.type = 'range'; input.min = '0'; input.max = '100'; input.step = '5';
      input.value = String(state.funding?.[dept] ?? 100); input.dataset.dept = dept;
      input.setAttribute('aria-label', `${label} funding percent`);
      const out = el('span', 'funding-value', `${input.value}%`);
      input.addEventListener('input', () => { setFunding(state, dept, Number(input.value)); out.textContent = `${state.funding[dept]}%`; afterChange(); });
      row.append(input, out);
      fGrid.append(row);
    }
    fundingBox.append(fGrid);

    // Bonds
    bondsBox.replaceChildren();
    bondsBox.append(el('div', 'budget-section-title', 'BONDS & DEBT'));
    const bonds = state.bonds || [];
    if (!bonds.length) bondsBox.append(el('p', 'budget-hint', 'No bonds outstanding. A $10,000 bond adds cash now and 8% annual interest to the monthly ledger.'));
    for (const b of bonds) {
      const row = el('div', 'bond-row'); row.dataset.bond = String(b.id);
      row.append(el('span', '', `Bond #${b.id} — ${money(b.principal)} at ${Math.round(b.rate * 100)}% · ${money(bondInterest(b))}/mo`));
      row.append(button('Repay', 'btn90 small-btn', () => {
        const r = repayBond(state, b.id);
        notice.textContent = r.ok ? `Retired Bond #${b.id} for ${money(r.amount)}.` : r.error;
        notice.classList.toggle('error', !r.ok);
        afterChange();
      }, { 'aria-label': `Repay bond ${b.id}` }));
      bondsBox.append(row);
    }
    const issue = button('Issue $10,000 Bond (8%)', 'btn90', () => {
      const r = issueBond(state, 10000, 0.08);
      notice.textContent = r.ok ? 'Bond issued: $10,000 added to the treasury.' : r.error;
      notice.classList.toggle('error', !r.ok);
      afterChange();
    });
    issue.dataset.action = 'issue-bond';
    bondsBox.append(issue);
  }

  function afterChange() {
    refresh();
    onChange?.();
  }
  refresh();
  return modal;
}
