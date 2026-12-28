// Small centered modal built on the same beveled window language as the city
// windows. Used for New City, quick help, pickers and confirmations.
let activeCleanup = null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function closeModal() {
  if (activeCleanup) { activeCleanup(); activeCleanup = null; }
}

export function openModal(layer, {
  title, content, footer, className = '', dismissible = true, onClose,
  initialFocus = null, width = null,
}) {
  closeModal();
  const previousFocus = document.activeElement;
  const backdrop = el('div', 'modal-backdrop');
  const win = el('div', `modal-window window-frame ${className}`.trim());
  if (width) win.style.width = typeof width === 'number' ? `${width}px` : width;
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-modal', 'true');
  win.setAttribute('aria-label', title);

  const bar = el('div', 'win-titlebar modal-titlebar');
  bar.append(el('span', 'win-title', title));
  if (dismissible) {
    const closeBtn = el('button', 'win-close', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close dialog');
    closeBtn.addEventListener('click', () => close());
    bar.append(closeBtn);
  }
  const body = el('div', 'win-body modal-body');
  if (content) body.append(content);
  const foot = el('div', 'modal-footer');
  if (footer) {
    for (const node of (Array.isArray(footer) ? footer : [footer])) foot.append(node);
  }
  win.append(bar, body);
  if (footer) win.append(foot);
  backdrop.append(win);
  layer.append(backdrop);

  let closed = false;
  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    activeCleanup = null;
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
    onClose?.(result);
  }
  function onKey(ev) {
    if (ev.key === 'Escape' && dismissible) {
      ev.preventDefault(); ev.stopPropagation(); close();
    }
  }
  document.addEventListener('keydown', onKey, true);
  if (dismissible) {
    backdrop.addEventListener('pointerdown', (ev) => { if (ev.target === backdrop) close(); });
  }
  activeCleanup = () => close();

  // Move focus inside the dialog once it is painted.
  requestAnimationFrame(() => {
    const target = initialFocus || win.querySelector('input:not([type=hidden]), select, button, [tabindex]');
    target?.focus?.({ preventScroll: true });
  });
  return { close, el: win, body, footer: foot, backdrop };
}

export function button(label, cls = 'btn90', onClick = null, attrs = {}) {
  const b = el('button', cls, label);
  b.type = 'button';
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'dataset') Object.assign(b.dataset, v);
    else b.setAttribute(k, v);
  }
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
