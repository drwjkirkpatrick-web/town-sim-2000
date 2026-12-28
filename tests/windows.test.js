import test from 'node:test';
import assert from 'node:assert/strict';
import { clampWindowPosition, cascadePosition } from '../src/ui/windowManager.js';

test('floating windows clamp inside the workspace', () => {
  const b = { width: 1000, height: 700 };
  assert.deepEqual(clampWindowPosition(-50, -20, 400, 300, b), { x: 8, y: 0 });
  assert.deepEqual(clampWindowPosition(900, 9999, 400, 300, b), { x: 592, y: 652 });
  assert.deepEqual(clampWindowPosition(300, 120, 400, 300, b), { x: 300, y: 120 });
});

test('cascade positions step diagonally and stay in bounds', () => {
  const b = { width: 1280, height: 700 };
  const p0 = cascadePosition(0, 600, b);
  const p1 = cascadePosition(1, 600, b);
  assert.ok(p1.y > p0.y);
  assert.ok(p0.x >= 8 && p0.y >= 0);
  const many = cascadePosition(99, 900, { width: 500, height: 400 });
  assert.ok(many.x >= 8);
});
