import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

test('buttons share a polished 1990s bevel system with hover, pressed and focus states', () => {
  for (const sel of ['.btn90', '.tool-btn', '.quick-btn', '.speed-btn', '.win-close', '.title-btn']) {
    assert.ok(css.includes(sel + ' {') || css.includes(sel + ' {'), `missing base rule ${sel}`);
  }
  assert.match(css, /\.btn90:hover\s*\{[^}]*box-shadow/s);
  assert.match(css, /\.btn90:active[^{]*\{[^}]*transform:\s*translateY\(1px\)/s);
  assert.match(css, /\.tool-btn:hover\s*\{[^}]*transform:\s*translateY\(-1px\)/s);
  assert.match(css, /\.tool-btn\.active::after\s*\{[^}]*background:\s*var\(--gold\)/s);
  assert.match(css, /\.quick-btn:hover\s*\{[^}]*background:\s*#efede4/s);
  assert.match(css, /\.quick-btn canvas\s*\{[^}]*border:\s*1px solid #85837c/s);
  assert.match(css, /\.win-close:hover\s*\{[^}]*background:\s*#c0392b/s);
  assert.match(css, /\.title-btn:hover\s*\{/);
  assert.match(css, /\.speed-btn\.active\s*\{[^}]*var\(--gold\)/s);
  assert.match(css, /\.btn90:focus-visible[^{]*\{[^}]*outline/s);
  assert.match(css, /\.tool-btn:focus-visible[^{]*\{[^}]*outline/s);
  // Buttons stay square and pixel-sharp: no rounded pill styling in chrome rules.
  const chromeSection = css.slice(0, css.indexOf('/* ---- Floating draggable city windows'));
  assert.doesNotMatch(chromeSection, /\.(btn90|tool-btn|quick-btn|speed-btn|win-close)[^{]*\{[^}]*border-radius/s);
});

test('variety showcase assets exist for docs and README', () => {
  const required = ['variety-trees.png', 'variety-town.png', 'variety-house.png', 'variety-shop.png', 'variety-office-block.png', 'variety-factory-complex.png'];
  for (const f of required) {
    const p = path.join(ROOT, 'docs', 'qa', f);
    assert.ok(fs.existsSync(p), `missing ${f}`);
    assert.ok(fs.statSync(p).size > 5000, `${f} too small`);
  }
});
