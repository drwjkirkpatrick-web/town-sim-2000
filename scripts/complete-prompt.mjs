#!/usr/bin/env node
// Mark one prompt done with evidence, regenerate PROMPTS.md, and validate.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContract, renderPrompts, OUTPUT_PATH } from './render-prompts.mjs';
import { validateContract } from './verify-prompts.mjs';

const [idArg, ...evidenceParts] = process.argv.slice(2);
const id = Number(idArg);
const evidence = evidenceParts.join(' ').trim();
if (!Number.isInteger(id) || id < 1 || id > 50 || !evidence) {
  console.error('Usage: node scripts/complete-prompt.mjs <id 1-50> "<evidence>"');
  process.exit(1);
}
const contract = loadContract();
const prompt = contract.prompts.find(p => p.id === id);
if (!prompt) { console.error('No such prompt'); process.exit(1); }
prompt.status = 'done';
prompt.evidence = evidence;
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'prompts.json'), JSON.stringify(contract, null, 2) + '\n');
fs.writeFileSync(OUTPUT_PATH, renderPrompts(contract));
const result = validateContract(contract);
if (!result.ok) { console.error(result.errors.join('\n')); process.exit(1); }
console.log(`Prompt ${String(id).padStart(2, '0')} done — ${prompt.title} (${result.done}/50)`);
