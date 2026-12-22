#!/usr/bin/env node
// Benchmarks: throughput and peak memory of a full check (quality, privacy and
// integrity rules) on generated customer CSV files.
//
//   node scripts/bench.mjs                 100k and 1M rows, prints a table
//   node scripts/bench.mjs --rows 100000   one size
//   node scripts/bench.mjs --save          also writes benchmarks/results.json
//   node scripts/bench.mjs --check         fails if a result breaks benchmarks/budgets.json
//
// Needs built packages (pnpm build). Each size runs in its own Node process,
// so peak memory is measured per size. Files are generated with a fixed seed
// into the system temp folder and reused.
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, tmpdir, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKER = join(ROOT, 'scripts', 'bench-worker.mjs');
const RESULTS = join(ROOT, 'benchmarks', 'results.json');
const BUDGETS = join(ROOT, 'benchmarks', 'budgets.json');
const DOMAINS = 'quality,privacy,integrity';
const GENERATOR_VERSION = 1;

const { values } = parseArgs({
  options: {
    rows: { type: 'string', multiple: true },
    save: { type: 'boolean', default: false },
    check: { type: 'boolean', default: false },
  },
});
const sizes = (values.rows ?? ['100000', '1000000']).map(Number);

// Small seeded generator (mulberry32), so every run sees the same file.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Amina',
  'Lucas',
  'Yacine',
  'Sofia',
  'Karim',
  'Emma',
  'Nadia',
  'Hugo',
  'Lina',
  'Omar',
];
const LAST = ['Benali', 'Martin', 'Haddad', 'Rossi', 'Mansour', 'Dubois', 'Saidi', 'Moreau'];
const COUNTRIES = ['DZ', 'FR', 'DE', 'ES', 'IT', 'US', 'BR', 'XX'];
const CURRENCIES = ['DZD', 'EUR', 'USD', 'BRL'];

/**
 * Writes a customer file with realistic defects: about 1% bad emails, 0.5%
 * duplicate ids, 2% missing phones, some unknown countries and future dates,
 * so the rules do real work instead of passing on clean data.
 */
async function generate(rows) {
  const dir = join(tmpdir(), 'worldcheck-bench');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `customers-${rows}-v${GENERATOR_VERSION}.csv`);
  if (existsSync(file)) return file;
  const next = random(rows);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const out = createWriteStream(file, { encoding: 'utf8' });
  const write = (line) =>
    out.write(line) ? Promise.resolve() : new Promise((r) => out.once('drain', r));
  await write(
    'customer_id,first_name,last_name,email,phone,country,signup_date,amount,currency,notes\n',
  );
  for (let i = 1; i <= rows; i++) {
    const id = next() < 0.005 && i > 1 ? Math.max(1, i - 1) : i;
    const first = pick(FIRST);
    const last = pick(LAST);
    const email =
      next() < 0.01
        ? `${first.toLowerCase()}.example.com`
        : `${first}.${last}${i}@example.com`.toLowerCase();
    const phone = next() < 0.02 ? '' : `+2135${String(Math.floor(next() * 1e8)).padStart(8, '0')}`;
    const year = next() < 0.003 ? 2031 : 2015 + Math.floor(next() * 10);
    const date = `${year}-${String(1 + Math.floor(next() * 12)).padStart(2, '0')}-${String(1 + Math.floor(next() * 28)).padStart(2, '0')}`;
    const amount = (next() * 5000).toFixed(2);
    const notes = next() < 0.001 ? `call back on +33612345678` : '';
    await write(
      `C${id},${first},${last},${email},${phone},${pick(COUNTRIES)},${date},${amount},${pick(CURRENCIES)},${notes}\n`,
    );
  }
  await new Promise((r) => out.end(r));
  return file;
}

function hardware() {
  const cpu = cpus();
  return {
    cpu: cpu[0]?.model.trim() ?? 'unknown',
    cores: cpu.length,
    memoryGiB: Math.round(totalmem() / 1024 ** 3),
    os: `${platform()} ${release()}`,
    node: process.version,
  };
}

const results = [];
for (const rows of sizes) {
  process.stdout.write(`generating ${rows.toLocaleString('en')} rows... `);
  const file = await generate(rows);
  process.stdout.write('running... ');
  // A larger heap is allowed so that 1M rows measure the engine, not the default limit.
  const out = execFileSync(process.execPath, ['--max-old-space-size=8192', WORKER, file, DOMAINS], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 20,
  });
  const r = JSON.parse(out.trim().split('\n').pop());
  results.push({ rows, ...r });
  console.log('done');
}

console.log(
  '\nrows        parse s  evaluate s  total s  records/s  peak RSS MiB  rules  timed out',
);
for (const r of results) {
  console.log(
    `${r.rows.toLocaleString('en').padEnd(10)}  ${(r.parseMs / 1000).toFixed(1).padStart(7)}  ${(r.evaluateMs / 1000).toFixed(1).padStart(10)}  ${(r.totalMs / 1000).toFixed(1).padStart(7)}  ${r.recordsPerSecond.toLocaleString('en').padStart(9)}  ${String(r.peakRssMiB).padStart(12)}  ${String(r.rules).padStart(5)}  ${r.timedOut.length === 0 ? 'none' : r.timedOut.join(', ')}`,
  );
}
const hw = hardware();
console.log(`\n${hw.cpu}, ${hw.cores} threads, ${hw.memoryGiB} GiB, ${hw.os}, Node ${hw.node}`);

if (values.save) {
  mkdirSync(dirname(RESULTS), { recursive: true });
  writeFileSync(
    RESULTS,
    JSON.stringify(
      { generatorVersion: GENERATOR_VERSION, domains: DOMAINS, hardware: hw, results },
      null,
      2,
    ) + '\n',
  );
  console.log(`saved ${RESULTS}`);
}

if (values.check) {
  const budgets = JSON.parse(readFileSync(BUDGETS, 'utf8'));
  const broken = [];
  for (const r of results) {
    const b = budgets.budgets[String(r.rows)];
    if (b === undefined) continue;
    if (r.recordsPerSecond < b.minRecordsPerSecond) {
      broken.push(
        `${r.rows} rows: ${r.recordsPerSecond} records/s is below ${b.minRecordsPerSecond}`,
      );
    }
    if (r.peakRssMiB > b.maxPeakRssMiB) {
      broken.push(`${r.rows} rows: peak ${r.peakRssMiB} MiB is above ${b.maxPeakRssMiB} MiB`);
    }
    if (r.timedOut.length > 0)
      broken.push(`${r.rows} rows: rules timed out: ${r.timedOut.join(', ')}`);
  }
  if (broken.length > 0) {
    console.error(`\nPerformance budget broken:\n  - ${broken.join('\n  - ')}`);
    process.exit(1);
  }
  console.log('\nAll results are within the performance budgets.');
}
