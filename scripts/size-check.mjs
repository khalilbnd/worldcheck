#!/usr/bin/env node
// Keeps the published packages small: the gzipped size of each package's ESM
// build (every .js file in dist, shared chunks included) must stay under its
// budget. The core matters most, since every user loads it.
//
//   node scripts/size-check.mjs        needs `pnpm build` first
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Budgets in KiB, gzipped. Raise one only on purpose, in the same pull request
// as the change that needs it.
const BUDGETS_KIB = {
  core: 50,
  quality: 10,
  privacy: 12,
  integrity: 7,
  packs: 16,
  report: 7,
  cli: 12,
};

const problems = [];
const rows = [];
for (const [pkg, budget] of Object.entries(BUDGETS_KIB)) {
  const dist = join(ROOT, 'packages', pkg, 'dist');
  const files = readdirSync(dist).filter((f) => /\.m?js$/.test(f));
  let raw = 0;
  let gzip = 0;
  for (const f of files) {
    const bytes = readFileSync(join(dist, f));
    raw += bytes.length;
    gzip += gzipSync(bytes, { level: 9 }).length;
  }
  const kib = gzip / 1024;
  rows.push(
    `${pkg.padEnd(10)} ${(raw / 1024).toFixed(1).padStart(7)} KiB  ${kib.toFixed(1).padStart(6)} KiB gzip  (budget ${budget})`,
  );
  if (kib > budget)
    problems.push(`${pkg}: ${kib.toFixed(1)} KiB gzipped is over its ${budget} KiB budget`);
}
console.log(rows.join('\n'));
if (problems.length > 0) {
  console.error(`\nPackage size budget broken:\n  - ${problems.join('\n  - ')}`);
  process.exit(1);
}
console.log('All packages are within their size budgets.');
