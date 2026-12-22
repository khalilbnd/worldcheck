#!/usr/bin/env node
// Bundler smoke test: bundles the library packages for the browser and runs
// the bundle. A Node-only import (node:fs, Buffer and so on) anywhere in core,
// quality, privacy, integrity, packs or report fails the build. The CLI and
// @worldcheck/packs/node are Node-only by design and are left out. Node
// globals such as Buffer and process are banned in source by the lint rules.
//
//   node scripts/bundle-smoke.mjs        needs `pnpm build` first
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Inside the repository, so the workspace packages resolve from the entry file.
const cache = join(ROOT, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const dir = mkdtempSync(join(cache, 'worldcheck-bundle-'));
const entry = join(dir, 'entry.js');
writeFileSync(
  entry,
  `import { Engine, RuleRegistry, jsonDataset } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';
import { registerPrivacy } from '@worldcheck/privacy';
import { registerIntegrity } from '@worldcheck/integrity';
import { loadBuiltinPack, registerPack } from '@worldcheck/packs';
import { formatReportHtml } from '@worldcheck/report';

export async function run() {
  const engine = new Engine({ registry: new RuleRegistry(), clock: () => new Date(0) });
  registerPrivacy(engine);
  registerQuality(engine);
  registerIntegrity(engine);
  registerPack(engine, loadBuiltinPack('gdpr'));
  const customers = jsonDataset('customers', [
    { customer_id: 'C1', email: 'ana@example.com', country: 'DZ' },
    { customer_id: 'C1', email: 'not-an-email', country: 'FR' },
  ]);
  const report = await engine.evaluate({ datasets: [customers] }, { asOf: '2026-01-01' });
  return { report, html: formatReportHtml(report) };
}
`,
);

const warnings = [];
try {
  const bundle = await rolldown({
    input: entry,
    platform: 'browser',
    onLog(level, log) {
      warnings.push(`${level}: ${log.message}`);
    },
  });
  const out = join(dir, 'bundle.mjs');
  await bundle.write({ file: out, format: 'esm' });
  await bundle.close();

  const nodeOnly = warnings.filter((w) =>
    /node:|built-?in|Buffer|process\b|unresolved|could not resolve/i.test(w),
  );
  if (nodeOnly.length > 0) {
    console.error(`Browser bundle uses Node-only code:\n  ${nodeOnly.join('\n  ')}`);
    process.exit(1);
  }
  const { run } = await import(pathToFileURL(out).href);
  const { report, html } = await run();
  const ok =
    report.findings.length > 0 &&
    report.findings.some((f) => f.outcome === 'fail') &&
    html.includes('not legal advice') &&
    !html.includes('not-an-email');
  if (!ok) {
    console.error('Browser bundle ran, but the report is not as expected.');
    process.exit(1);
  }
  console.log(
    `Bundle smoke test: browser bundle of 6 packages built and ran (${report.findings.length} findings, status ${report.status}).`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
