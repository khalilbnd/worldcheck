// Validates a customer CSV file with the WorldCheck quality rules plus the
// declarative rules in rules.json, and prints a readable report.
//
//   node validate.mjs [customers.csv]
//
// Exit code: 0 when nothing failed, 1 when at least one rule failed.
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Engine, csvDataset, formatReport, parseJson } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';

const file = process.argv[2] ?? new URL('./customers.csv', import.meta.url);

// The file is streamed in chunks; it is never held in memory as one string.
const customers = await csvDataset('customers', createReadStream(file));

const engine = registerQuality(new Engine());
const rules = parseJson(await readFile(new URL('./rules.json', import.meta.url), 'utf8'));
engine.registry.registerAll(rules);

const report = await engine.evaluate({ datasets: [customers] });
console.log(formatReport(report));
process.exitCode = report.status === 'fail' ? 1 : 0;
