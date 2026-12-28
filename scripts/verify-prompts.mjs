#!/usr/bin/env node
// Validate the 50-prompt contract and prove PROMPTS.md is in sync with it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContract, renderPrompts, OUTPUT_PATH } from './render-prompts.mjs';

const KINDS = new Set(['foundation', 'visual', 'engine', 'ui', 'simulation', 'content', 'audio', 'qa', 'docs', 'release']);
const STATUSES = new Set(['pending', 'in_progress', 'done']);
const EXPECTED_PHASES = new Map([[1, 10], [2, 11], [3, 10], [4, 10], [5, 9]]);

export function validateContract(contract) {
  const errors = [];
  const prompts = contract.prompts || [];
  if (prompts.length !== 50) errors.push(`expected 50 prompts, found ${prompts.length}`);
  const ids = prompts.map(p => p.id);
  for (let i = 0; i < 50; i++) if (ids[i] !== i + 1) errors.push(`prompt ids must be sequential; index ${i} has id ${ids[i]}`);
  for (const phase of contract.phases || []) {
    const count = prompts.filter(p => p.phase === phase.id).length;
    if (EXPECTED_PHASES.get(phase.id) !== count) errors.push(`phase ${phase.id} expected ${EXPECTED_PHASES.get(phase.id)} prompts, found ${count}`);
  }
  const seen = new Set();
  for (const p of prompts) {
    const tag = `prompt ${p.id}`;
    if (seen.has(p.id)) errors.push(`${tag}: duplicate id`);
    seen.add(p.id);
    if (!p.title || p.title.length < 4) errors.push(`${tag}: missing title`);
    if (!KINDS.has(p.kind)) errors.push(`${tag}: invalid kind ${p.kind}`);
    if (!STATUSES.has(p.status)) errors.push(`${tag}: invalid status ${p.status}`);
    if (!p.summary || !p.build) errors.push(`${tag}: summary/build required`);
    if (!Array.isArray(p.acceptance) || p.acceptance.length < 2) errors.push(`${tag}: needs at least two acceptance criteria`);
    if (!p.verify) errors.push(`${tag}: verify command required`);
    if (!Array.isArray(p.dependsOn)) errors.push(`${tag}: dependsOn must be an array`);
    for (const d of p.dependsOn || []) {
      if (!(d >= 1 && d < p.id)) errors.push(`${tag}: dependency ${d} must be an earlier prompt`);
    }
    if (p.status === 'done' && !p.evidence) errors.push(`${tag}: done prompts require evidence`);
    if (p.status !== 'done' && p.evidence) errors.push(`${tag}: pending prompts must not claim evidence`);
  }
  if (prompts.length === 50) {
    const rendered = renderPrompts(contract);
    if (!fs.existsSync(OUTPUT_PATH)) errors.push('PROMPTS.md is missing; run npm run prompts:render');
    else if (fs.readFileSync(OUTPUT_PATH, 'utf8') !== rendered) errors.push('PROMPTS.md is out of date; run npm run prompts:render');
  }
  return { ok: errors.length === 0, errors, count: prompts.length, done: prompts.filter(p => p.status === 'done').length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = validateContract(loadContract());
  if (!result.ok) {
    console.error('Prompt contract FAILED:');
    for (const e of result.errors) console.error(' - ' + e);
    process.exit(1);
  }
  console.log(`Prompt contract OK — ${result.count} prompts, ${result.done} done, PROMPTS.md in sync`);
}
