// Runs one benchmark in a fresh process and prints its measurements as JSON.
// Usage: node scripts/bench-worker.mjs <file.csv> <domains>
// Started by scripts/bench.mjs; not meant to be run by hand.
import { createReadStream } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { Engine, RuleRegistry, csvDataset } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';
import { registerPrivacy } from '@worldcheck/privacy';
import { registerQuality } from '@worldcheck/quality';

const [file, domainList] = process.argv.slice(2);
if (file === undefined || domainList === undefined) {
  console.error('usage: bench-worker.mjs <file.csv> <domains>');
  process.exit(2);
}
const domains = domainList.split(',');

const engine = new Engine({ registry: new RuleRegistry(), clock: () => new Date(0) });
registerPrivacy(engine);
registerQuality(engine);
registerIntegrity(engine);

const t0 = performance.now();
const dataset = await csvDataset('customers', createReadStream(file, { encoding: 'utf8' }));
const t1 = performance.now();
// Same settings as the CLI: the default per-rule time limit (10 s) applies,
// and rules that run out of time are counted below.
const report = await engine.evaluate({ datasets: [dataset] }, { asOf: '2026-01-01' }, { domains });
const t2 = performance.now();
const records = dataset.records.length;

process.stdout.write(
  JSON.stringify({
    records,
    rules: report.summary.total,
    status: report.status,
    timedOut: report.findings.filter((f) => f.reason?.code === 'timeout').map((f) => f.ruleId),
    parseMs: Math.round(t1 - t0),
    evaluateMs: Math.round(t2 - t1),
    totalMs: Math.round(t2 - t0),
    recordsPerSecond: Math.round(records / ((t2 - t0) / 1000)),
    // maxRSS is in kibibytes: the peak resident memory of this process.
    peakRssMiB: Math.round(process.resourceUsage().maxRSS / 1024),
  }) + '\n',
);
