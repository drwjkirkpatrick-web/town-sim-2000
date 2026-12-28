import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/serve.mjs';

const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

test('responsive rules cover tablet and phone breakpoints', () => {
  assert.match(css, /@media \(max-width: 820px\)/);
  assert.match(css, /@media \(max-width: 520px\)/);
  assert.match(css, /\.tool-window\s*\{[^}]*transform:\s*scale\(\.78\)/s);
  assert.match(css, /\.minimap-window\s*\{[^}]*transform:\s*scale\(\.68\)/s);
  assert.match(css, /\.hud-stack\s*\{\s*display:\s*none/);
});

test('accessibility affordances are present', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  const renderer = fs.readFileSync(path.join(ROOT, 'src/render/renderer.js'), 'utf8');
  assert.match(renderer, /prefers-reduced-motion/);
  assert.match(renderer, /this\.reducedMotion/);
  assert.doesNotMatch(html, /tabindex="[1-9]/);
});
