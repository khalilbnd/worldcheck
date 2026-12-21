// Checks a customers file and an orders file for data quality, privacy and
// integrity problems in one report.
//
//   node check.mjs            # readable report
//   node check.mjs --json     # the full JSON report
//
// The run date is fixed so the report is reproducible; remove `asOf` and the
// clock to use today's date.
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Engine, csvDataset, formatReport, parseJson } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';
import { registerPrivacy } from '@worldcheck/privacy';
import { registerQuality } from '@worldcheck/quality';

const here = (file) => new URL(file, import.meta.url);

const customers = await csvDataset('customers', createReadStream(here('customers.csv')));
const orders = await csvDataset('orders', createReadStream(here('orders.csv')));
const context = parseJson(await readFile(here('context.json'), 'utf8'));

const engine = new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') });
registerQuality(engine);
registerPrivacy(engine);
registerIntegrity(engine);

const report = await engine.evaluate(
  { datasets: [customers, orders] },
  { ...context, asOf: '2026-12-21' },
);
console.log(
  process.argv.includes('--json') ? JSON.stringify(report, null, 2) : formatReport(report),
);
process.exitCode = report.status === 'fail' ? 1 : 0;
