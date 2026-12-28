// Title screen + original pixelated wordmark. The live attract-mode city stays
// visible behind the title overlay, so the game opens on a moving postcard.
import { iconCanvas } from './icons.js';

export function drawTitleLogo(canvas) {
  const W = 360, H = 94;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);

  const text = 'TOWN SIM 2000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Fit the wordmark to the little canvas so every glyph stays chunky.
  let size = 44;
  do {
    ctx.font = `900 ${size}px "Trebuchet MS", "DejaVu Sans", Verdana, sans-serif`;
    size -= 1;
  } while (ctx.measureText(text).width > 332 && size > 22);

  // Hard offset shadow
  ctx.fillStyle = '#06183a';
  ctx.fillText(text, 184, 47);
  // Deep outline
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#06183a';
  ctx.lineWidth = 9;
  ctx.strokeText(text, 180, 42);
  // Glossy 90s sky fill
  const g = ctx.createLinearGradient(0, 16, 0, 68);
  g.addColorStop(0, '#f8fdff');
  g.addColorStop(0.34, '#bfe4ff');
  g.addColorStop(0.62, '#5b9bea');
  g.addColorStop(1, '#1c49a8');
  ctx.fillStyle = g;
  ctx.fillText(text, 180, 42);
  // Tiny top highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeText(text, 180, 40.5);

  // Tagline strip
  ctx.font = '700 10px "Lucida Console", "DejaVu Sans Mono", monospace';
  ctx.fillStyle = '#06183a';
  ctx.fillText('T H E   U L T I M A T E   T O W N   S I M U L A T O R', 181, 76);
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('T H E   U L T I M A T E   T O W N   S I M U L A T O R', 180, 75);
}

export function initTitleScreen(container, { hasSave, onNew, onContinue, onHowTo, onAbout }) {
  container.replaceChildren();
  const content = document.createElement('div');
  content.className = 'title-content';

  const kicker = document.createElement('div');
  kicker.className = 'title-kicker';
  kicker.textContent = 'EST. 2000  ·  MAYORAL EDITION  ·  CD-ROM';

  const logo = document.createElement('canvas');
  logo.id = 'title-logo';
  logo.setAttribute('role', 'img');
  logo.setAttribute('aria-label', 'Town Sim 2000');
  drawTitleLogo(logo);

  const tagline = document.createElement('p');
  tagline.className = 'title-tagline';
  tagline.textContent = 'Build a town. Balance the books. Chase a vision.';

  const menu = document.createElement('nav');
  menu.className = 'title-menu';
  menu.setAttribute('aria-label', 'Main menu');

  function makeBtn(label, icon, action, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn90 title-btn ${cls}`.trim();
    b.dataset.titleAction = action;
    const ic = iconCanvas(icon, 1.5);
    b.append(ic);
    const span = document.createElement('span');
    span.textContent = label;
    b.append(span);
    return b;
  }

  const btnContinue = makeBtn('Continue Saved City', 'save', 'continue', 'primary');
  const btnNew = makeBtn('Start New City', 'cityhall', 'new');
  const btnHow = makeBtn('How to Play', 'book', 'howto');
  const btnAbout = makeBtn('About', 'help', 'about');
  menu.append(btnContinue, btnNew, btnHow, btnAbout);

  const foot = document.createElement('div');
  foot.className = 'title-foot';
  foot.textContent = 'Original browser homage · every tile, icon and sound is drawn in code';

  const legal = document.createElement('div');
  legal.className = 'title-legal';
  legal.textContent = 'Not affiliated with Maxis or Electronic Arts.';

  content.append(kicker, logo, tagline, menu, foot);
  container.append(content, legal);

  btnContinue.addEventListener('click', () => { if (!btnContinue.disabled) onContinue?.(); });
  btnNew.addEventListener('click', () => onNew?.());
  btnHow.addEventListener('click', () => onHowTo?.());
  btnAbout.addEventListener('click', () => onAbout?.());

  const checkSave = () => (typeof hasSave === 'function' ? !!hasSave() : !!hasSave);
  function refresh(canSave) {
    btnContinue.disabled = !canSave;
    btnContinue.setAttribute('aria-disabled', canSave ? 'false' : 'true');
    btnContinue.title = canSave ? 'Continue from your latest save' : 'No saved city yet — start a new one';
  }
  refresh(checkSave());
  return { refresh, show: () => { container.hidden = false; refresh(checkSave()); }, hide: () => { container.hidden = true; } };
}
