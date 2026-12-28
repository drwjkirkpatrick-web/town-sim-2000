import test from 'node:test';
import assert from 'node:assert/strict';
import { validateContract } from '../scripts/verify-prompts.mjs';
import { loadContract } from '../scripts/render-prompts.mjs';

test('prompt contract: 50 sequential prompts, valid phases, evidence on every done prompt, PROMPTS.md in sync', () => {
  const contract = loadContract();
  const res = validateContract(contract);
  assert.equal(res.count, 50);
  assert.equal(res.ok, true, res.errors.join('; '));
  const ids = contract.prompts.map(p => p.id);
  assert.deepEqual(ids, Array.from({ length: 50 }, (_, i) => i + 1));
  // Every prompt carries acceptance criteria and verification; done ones carry evidence.
  for (const p of contract.prompts) {
    assert.ok(p.acceptance.length >= 2, `prompt ${p.id} acceptance`);
    assert.ok(p.verify && p.verify.length > 0, `prompt ${p.id} verify`);
    if (p.status === 'done') assert.ok(p.evidence && p.evidence.length >= 10, `prompt ${p.id} evidence`);
  }
  const done = contract.prompts.filter(p => p.status === 'done').length;
  assert.ok(done >= 45, `expected at least 45 done, found ${done}`);
});
