import test from 'node:test';
import assert from 'node:assert/strict';
import { ICON_MAPS, validateIconMaps } from '../src/ui/icons.js';
import { TOOL_ROWS, QUICK_BUTTONS, ALL_TOOLS } from '../src/ui/toolbar.js';

test('all pixel icon maps are valid 12×12 grids', () => {
  assert.deepEqual(validateIconMaps(), []);
  assert.ok(Object.keys(ICON_MAPS).length >= 36);
});

test('tool palette has 30 unique tools across ten rows', () => {
  assert.equal(TOOL_ROWS.length, 10);
  for (const row of TOOL_ROWS) assert.equal(row.length, 3);
  const ids = ALL_TOOLS.map(t => t.id);
  assert.equal(ids.length, 30);
  assert.equal(new Set(ids).size, 30);
  for (const tool of ALL_TOOLS) {
    assert.ok(ICON_MAPS[tool.icon], `${tool.id} icon ${tool.icon}`);
    assert.ok(tool.name && tool.desc, `${tool.id} metadata`);
  }
});

test('essential tools and quick-desk actions are present', () => {
  const ids = new Set(ALL_TOOLS.map(t => t.id));
  for (const id of ['pointer', 'bulldoze', 'query', 'zone-r', 'zone-c', 'zone-i', 'dense-toggle', 'road', 'rail', 'wire', 'power-plant', 'pipe', 'water-pump', 'water-tower', 'park', 'police', 'fire', 'school', 'hospital', 'stadium', 'raise', 'lower', 'tree', 'water-tool', 'zoom-in', 'zoom-out', 'rotate', 'center', 'underground', 'help']) {
    assert.ok(ids.has(id), `tool ${id}`);
  }
  assert.equal(QUICK_BUTTONS.length, 8);
  for (const q of QUICK_BUTTONS) assert.ok(ICON_MAPS[q.icon], `quick icon ${q.icon}`);
  const shortcuts = ALL_TOOLS.filter(t => t.key).map(t => t.key);
  assert.equal(new Set(shortcuts).size, shortcuts.length, 'shortcuts are unique');
});
