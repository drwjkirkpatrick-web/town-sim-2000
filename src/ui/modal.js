// Modal dialogs and draggable floating city windows on the same beveled frame.
import { clampWindowPosition, cascadePosition } from './windowManager.js';

let activeModal = null;
const floatingStack = [];
let zTop = 80;
let cascade = 0;

function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

function notifyWindows() {
  const open = floatingStack.map(f => f.title);
  window.dispatchEvent(new CustomEvent('town:windows-changed', { detail: { open } }));
}

export function closeModal() {
  if (activeModal) { activeModal.close(); return; }
  const top = floatingStack[floatingStack.length - 1];
  if (top) top.close();
}

export function closeAllModals() {
  if (activeModal) activeModal.close();
  for (const f of floatingStack.slice()) f.close();
}

export function openModal(layer, {
  title, content, footer, className = '', dismissible = true, onClose,
  initialFocus = null, width = null, floating = false,
}) {
  if (!floating && activeModal) activeModal.close();
  const previousFocus = document.activeElement;
  const win = el('div', `modal-window window-frame ${className}`.trim());
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-modal', floating ? 'false' : 'true');
  win.setAttribute('aria-label', title);
  win.dataset.windowTitle = title;
  const wpx = width ? (typeof width === 'number' ? width : parseInt(width, 10) || 520) : 520;
  win.style.width = `${wpx}px`;
  win.style.maxWidth = floating ? 'calc(100% - 16px)' : '';

  const bar = el('div', 'win-titlebar modal-titlebar');
  bar.append(el('span', 'win-title', title));
  if (dismissible) {
    const closeBtn = el('button', 'win-close', '×');
    closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close window');
    bar.append(closeBtn);
  }
  const body = el('div', 'win-body modal-body');
  if (content) body.append(content);
  const foot = el('div', 'modal-footer');
  if (footer) for (const node of (Array.isArray(footer) ? footer : [footer])) foot.append(node);
  win.append(bar, body);
  if (footer) win.append(foot);

  let closed = false;
  let backdrop = null;
  let stackEntry = null;
  let onKey = null;

  function close(result) {
    if (closed) return;
    closed = true;
    if (onKey) document.removeEventListener('keydown', onKey, true);
    win.remove(); backdrop?.remove();
    if (stackEntry) {
      const idx = floatingStack.indexOf(stackEntry);
      if (idx >= 0) floatingStack.splice(idx, 1);
      notifyWindows();
    }
    if (activeModal === api) activeModal = null;
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
    onClose?.(result);
  }
  const api = { close, el: win, body, footer: foot, backdrop: null, title, floating };

  function bringToFront() {
    if (!floating) return;
    win.style.zIndex = String(++zTop);
    const idx = floatingStack.indexOf(stackEntry);
    if (idx >= 0 && idx !== floatingStack.length - 1) { floatingStack.splice(idx, 1); floatingStack.push(stackEntry); }
    notifyWindows();
  }

  if (floating) {
    win.classList.add('floating-window');
    win.style.position = 'absolute';
    layer.append(win);
    const bounds = { width: layer.clientWidth || window.innerWidth, height: layer.clientHeight || window.innerHeight };
    const pos = cascadePosition(cascade++, wpx, bounds);
    win.style.left = `${pos.x}px`; win.style.top = `${pos.y}px`;
    win.style.zIndex = String(++zTop);
    stackEntry = { close, win, title };
    floatingStack.push(stackEntry);
    win.addEventListener('pointerdown', bringToFront, true);
    bar.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.win-close')) return;
      ev.preventDefault();
      const startX = ev.clientX, startY = ev.clientY;
      const startLeft = parseFloat(win.style.left) || 0, startTop = parseFloat(win.style.top) || 0;
      const move = (e) => {
        const b = { width: layer.clientWidth || window.innerWidth, height: layer.clientHeight || window.innerHeight };
        const p = clampWindowPosition(startLeft + e.clientX - startX, startTop + e.clientY - startY, win.offsetWidth, win.offsetHeight, b);
        win.style.left = `${p.x}px`; win.style.top = `${p.y}px`;
      };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    notifyWindows();
  } else {
    backdrop = el('div', 'modal-backdrop');
    backdrop.append(win);
    layer.append(backdrop);
    activeModal = api;
    onKey = (ev) => {
      if (ev.key === 'Escape' && dismissible) { ev.preventDefault(); ev.stopPropagation(); close(); }
    };
    document.addEventListener('keydown', onKey, true);
    if (dismissible) backdrop.addEventListener('pointerdown', (ev) => { if (ev.target === backdrop) close(); });
  }

  const closeBtn = bar.querySelector('.win-close');
  if (closeBtn) closeBtn.addEventListener('click', () => close());

  requestAnimationFrame(() => {
    const target = initialFocus || win.querySelector('input:not([type=hidden]), select, button, [tabindex]');
    target?.focus?.({ preventScroll: true });
  });
  return api;
}

document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || activeModal) return;
  const top = floatingStack[floatingStack.length - 1];
  if (top) { ev.preventDefault(); top.close(); }
}, true);

export function button(label, cls = 'btn90', onClick = null, attrs = {}) {
  const b = el('button', cls, label); b.type = 'button';
  for (const [k, v] of Object.entries(attrs)) { if (k === 'dataset') Object.assign(b.dataset, v); else b.setAttribute(k, v); }
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
