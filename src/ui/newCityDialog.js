// New City dialog: name, difficulty wallet, seed and a first look at the
// starting funds from the 1993 manual ($20k easy / $10k medium; $5k hard).
import { openModal, closeModal, button } from './modal.js';
import { CITY_NAMES, normalizeCityOptions, randomCityName, randomSeed } from '../core/founding.js';
import { DIFFICULTY } from '../core/catalog.js';
import { SCENARIOS } from '../core/scenarios.js';

export function buildNewCityForm(defaults = {}) {
  const d = normalizeCityOptions(defaults);
  const form = document.createElement('form');
  form.className = 'new-city-form';
  form.id = 'new-city-form';

  const intro = document.createElement('p');
  intro.className = 'dialog-intro';
  intro.textContent = 'A blank valley, a treasury and your imagination. Name your town and pick how forgiving the world will be.';
  form.append(intro);

  const nameRow = document.createElement('label');
  nameRow.className = 'form-row';
  nameRow.append(Object.assign(document.createElement('span'), { className: 'form-label', textContent: 'City name' }));
  const nameInput = document.createElement('input');
  nameInput.id = 'nc-name'; nameInput.name = 'name'; nameInput.type = 'text';
  nameInput.maxLength = 28; nameInput.value = d.name; nameInput.autocomplete = 'off';
  nameInput.setAttribute('aria-label', 'City name');
  const nameWrap = document.createElement('div');
  nameWrap.className = 'input-with-btn';
  nameWrap.append(nameInput);
  const dice = button('Random', 'btn90 small-btn', () => { nameInput.value = randomCityName(); nameInput.focus(); }, { 'aria-label': 'Random city name' });
  nameWrap.append(dice);
  nameRow.append(nameWrap);
  form.append(nameRow);

  const diffFieldset = document.createElement('fieldset');
  diffFieldset.className = 'form-row diff-row';
  const legend = document.createElement('legend');
  legend.className = 'form-label';
  legend.textContent = 'Difficulty';
  diffFieldset.append(legend);
  const choices = document.createElement('div');
  choices.className = 'choice-grid';
  const blurbs = {
    easy: ['Easy', 'A gentle start', 'Fewer disasters'],
    medium: ['Medium', 'The intended pace', 'Some hazards'],
    hard: ['Hard', 'Thin wallet', 'Frequent hazards'],
  };
  for (const [id, info] of Object.entries(DIFFICULTY)) {
    const label = document.createElement('label');
    label.className = 'choice-card';
    const radio = document.createElement('input');
    radio.type = 'radio'; radio.name = 'difficulty'; radio.value = id;
    radio.checked = id === d.difficulty;
    const body = document.createElement('span');
    body.className = 'choice-body';
    const title = document.createElement('strong'); title.textContent = blurbs[id][0];
    const funds = document.createElement('span'); funds.className = 'choice-funds'; funds.textContent = `$${info.funds.toLocaleString('en-US')}`;
    const note = document.createElement('small'); note.textContent = blurbs[id][2];
    body.append(title, funds, note);
    label.append(radio, body);
    choices.append(label);
  }
  diffFieldset.append(choices);
  form.append(diffFieldset);

  const seedRow = document.createElement('label');
  seedRow.className = 'form-row';
  seedRow.append(Object.assign(document.createElement('span'), { className: 'form-label', textContent: 'Landscape seed' }));
  const seedInput = document.createElement('input');
  seedInput.id = 'nc-seed'; seedInput.name = 'seed'; seedInput.type = 'text';
  seedInput.inputMode = 'numeric'; seedInput.value = String(d.seed); seedInput.autocomplete = 'off';
  seedInput.setAttribute('aria-describedby', 'nc-seed-hint');
  const seedWrap = document.createElement('div');
  seedWrap.className = 'input-with-btn';
  seedWrap.append(seedInput);
  seedWrap.append(button('New Seed', 'btn90 small-btn', () => { seedInput.value = String(randomSeed()); seedInput.focus(); }, { 'aria-label': 'Generate a new landscape seed' }));
  seedRow.append(seedWrap);
  const seedHint = document.createElement('small');
  seedHint.id = 'nc-seed-hint'; seedHint.className = 'form-hint';
  seedHint.textContent = 'Same seed, same valley. Try 2000 for the classic Millbrook map.';
  seedRow.append(seedHint);
  form.append(seedRow);

  const scenarioRow = document.createElement('div');
  scenarioRow.className = 'form-row';
  scenarioRow.append(Object.assign(document.createElement('span'), { className: 'form-label', textContent: 'Scenario' }));
  const scenarioBox = document.createElement('div');
  scenarioBox.className = 'scenario-line';
  const scenarioSelect = document.createElement('select');
  scenarioSelect.id = 'nc-scenario'; scenarioSelect.name = 'scenario';
  scenarioSelect.className = 'scenario-select';
  for (const sc of SCENARIOS) {
    const o = document.createElement('option'); o.value = sc.id; o.textContent = sc.name; scenarioSelect.append(o);
  }
  scenarioSelect.value = d.scenarioId && SCENARIOS.some(s => s.id === d.scenarioId) ? d.scenarioId : 'freeplay';
  const scenText = document.createElement('span');
  const setBlurb = () => { const sc = SCENARIOS.find(s => s.id === scenarioSelect.value) || SCENARIOS[0]; scenText.textContent = sc.blurb; };
  scenarioSelect.addEventListener('change', setBlurb); setBlurb();
  scenarioBox.append(scenarioSelect, scenText);
  scenarioRow.append(scenarioBox);
  form.append(scenarioRow);

  const error = document.createElement('div');
  error.className = 'form-error'; error.id = 'nc-error'; error.setAttribute('role', 'alert'); error.hidden = true;
  form.append(error);

  return { form, nameInput, seedInput, scenarioSelect, error, choices };
}

export function openNewCityDialog(layer, { defaults = {}, onStart, onCancel } = {}) {
  const built = buildNewCityForm(defaults);
  const { form, nameInput, seedInput, error } = built;

  const cancel = button('Cancel', 'btn90', () => { closeModal(); onCancel?.(); });
  const start = button('Found City', 'btn90 primary', () => submit(), { type: 'submit' });

  const modal = openModal(layer, {
    title: 'Start New City',
    content: form,
    footer: [cancel, start],
    className: 'new-city-dialog',
    width: 590,
    initialFocus: nameInput,
    onClose: (result) => { if (!result) onCancel?.(); },
  });

  function submit() {
    const fd = new FormData(form);
    const difficulty = String(fd.get('difficulty') || 'medium');
    const rawName = String(fd.get('name') || '');
    const rawSeed = String(fd.get('seed') || '');
    if (!['easy', 'medium', 'hard'].includes(difficulty)) {
      error.textContent = 'Pick a difficulty.'; error.hidden = false; return;
    }
    if (rawSeed.trim() === '') {
      error.textContent = 'Enter a landscape seed (or press New Seed).'; error.hidden = false; seedInput.focus(); return;
    }
    const scenarioId = String(fd.get('scenario') || 'freeplay');
    const opts = normalizeCityOptions({ name: rawName, difficulty, seed: rawSeed.trim(), scenarioId });
    error.hidden = true;
    modal.close({ started: true });
    onStart?.(opts);
  }

  form.addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
  // Hook the footer button to form submit via requestSubmit so validation is one path.
  start.addEventListener('click', (ev) => { ev.preventDefault(); if (form.requestSubmit) form.requestSubmit(); else submit(); });
  return modal;
}
