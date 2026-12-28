import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/serve.mjs';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

test('1990s chrome markup is present', () => {
  for (const label of ['File', 'Speed', 'Options', 'Disasters', 'Windows', 'Newspaper', 'Help']) {
    assert.match(html, new RegExp(`>${label}<`), `menu ${label}`);
  }
  assert.match(html, /id="title-readout"/);
  assert.match(html, /id="statusbar"/);
  assert.match(html, /id="toolbar"/);
  assert.match(html, /id="city-canvas"/);
});

test('chrome uses shared 1990s design tokens and bevels', () => {
  assert.match(css, /--silver:\s*#c6c6c6/);
  assert.match(css, /--blue:\s*#1f3f8f/);
  assert.match(css, /--bevel-up:/);
  assert.match(css, /\.window-frame\s*\{/);
  assert.doesNotMatch(css, /border-radius:\s*(8|10|12|16|20)px/);
  assert.doesNotMatch(css, /box-shadow:\s*0\s+\d+px\s+\d+px\s+rgba/);
});

test('no external assets are loaded by the shell', () => {
  assert.doesNotMatch(html, /(?:src|href)=["']https?:\/\//i);
  assert.doesNotMatch(css, /url\(\s*["']?https?:\/\//i);
  assert.doesNotMatch(html, /<img\b/i);
});
