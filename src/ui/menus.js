// Menu bar controller: one dropdown open at a time, click-away to close,
// keyboard Escape support, and a single `town:action` event for every item.
export function initMenus(root, onAction) {
  const items = [...root.querySelectorAll('.menu-root')];
  let openRoot = null;

  function closeAll() {
    for (const r of items) {
      r.classList.remove('open');
      r.querySelector('.menu-item')?.setAttribute('aria-expanded', 'false');
    }
    openRoot = null;
  }

  function open(rootEl) {
    if (openRoot === rootEl) return closeAll();
    closeAll();
    rootEl.classList.add('open');
    rootEl.querySelector('.menu-item')?.setAttribute('aria-expanded', 'true');
    openRoot = rootEl;
  }

  for (const r of items) {
    const trigger = r.querySelector('.menu-item');
    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      open(r);
    });
    trigger.addEventListener('pointerenter', () => {
      if (openRoot && openRoot !== r) open(r);
    });
    r.querySelectorAll('.menu-drop button').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const action = btn.dataset.action;
        closeAll();
        onAction?.(action, btn);
      });
    });
  }

  document.addEventListener('pointerdown', (ev) => {
    if (openRoot && !root.contains(ev.target)) closeAll();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && openRoot) { closeAll(); ev.stopPropagation(); }
  });
  return { closeAll, isOpen: () => !!openRoot };
}
