// Compact top-of-city status strip: population, approval and the four speed
// buttons. The strip is intentionally small so the city stays the star.
export function buildHud(container, { onSpeed } = {}) {
  container.replaceChildren();
  const strip = document.createElement('div');
  strip.className = 'hud-strip';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'City status and simulation speed');

  function cell(label, valueId) {
    const c = document.createElement('div');
    c.className = 'hud-cell';
    const l = document.createElement('span'); l.className = 'hud-label'; l.textContent = label;
    const v = document.createElement('span'); v.className = 'hud-value'; v.id = valueId; v.textContent = '—';
    c.append(l, v);
    return c;
  }
  const pop = cell('POP', 'hud-pop');
  const appr = cell('APPROVAL', 'hud-approval');
  strip.append(pop, appr);
  const goalCell = document.createElement('div'); goalCell.className = 'hud-cell hud-goal-cell'; goalCell.id = 'hud-goal-cell'; goalCell.hidden = true;
  const goalLabel = document.createElement('span'); goalLabel.className = 'hud-label'; goalLabel.textContent = 'GOAL';
  const goalVal = document.createElement('span'); goalVal.className = 'hud-value hud-goal-value'; goalVal.id = 'hud-goal-value';
  goalCell.append(goalLabel, goalVal); strip.append(goalCell);

  // Data overlay selector (land value, pollution, crime, fire coverage, utilities)
  const ovCell = document.createElement('div');
  ovCell.className = 'hud-cell hud-overlay-cell';
  const ovLabel = document.createElement('span'); ovLabel.className = 'hud-label'; ovLabel.textContent = 'VIEW';
  const ovSelect = document.createElement('select');
  ovSelect.className = 'hud-select'; ovSelect.id = 'overlay-select';
  ovSelect.setAttribute('aria-label', 'Map data overlay');
  for (const [value, label] of [['none', 'Normal'], ['landValue', 'Land Value'], ['pollution', 'Pollution'], ['crime', 'Crime'], ['fire', 'Fire Coverage'], ['power', 'Power'], ['water', 'Water']]) {
    const o = document.createElement('option'); o.value = value; o.textContent = label; ovSelect.append(o);
  }
  ovSelect.addEventListener('change', () => onOverlay?.(ovSelect.value === 'none' ? null : ovSelect.value));
  ovCell.append(ovLabel, ovSelect);
  strip.append(ovCell);

  const speedWrap = document.createElement('div');
  speedWrap.className = 'hud-speed';
  speedWrap.setAttribute('role', 'group');
  speedWrap.setAttribute('aria-label', 'Simulation speed');
  const labels = { 0: 'II', 1: '1×', 2: '2×', 3: '3×' };
  const titles = { 0: 'Pause (Space)', 1: 'Normal speed (1)', 2: 'Fast (2)', 3: 'Cheetah (3)' };
  const buttons = new Map();
  for (const speed of [0, 1, 2, 3]) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'speed-btn'; b.dataset.speed = String(speed);
    b.textContent = labels[speed]; b.title = titles[speed];
    b.setAttribute('aria-label', titles[speed]);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => onSpeed?.(speed));
    buttons.set(speed, b);
    speedWrap.append(b);
  }
  strip.append(speedWrap);
  container.append(strip);

  let lastSpeed = null;
  return {
    strip, buttons,
    setSpeed(speed) {
      lastSpeed = speed;
      for (const [s, b] of buttons) {
        const on = s === speed;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    },
    getSpeed: () => lastSpeed,
    update(state) {
      const pop = Math.round(state.stats?.population || 0);
      const approval = Math.round(state.stats?.approval ?? 68);
      const p = strip.querySelector('#hud-pop');
      const a = strip.querySelector('#hud-approval');
      if (p) p.textContent = pop.toLocaleString('en-US');
      if (a) a.textContent = `${approval}%`;
      if (a) a.style.color = approval >= 60 ? '#1d5c2c' : approval >= 40 ? '#8a5b00' : '#9a1d16';
    },
  };
}
