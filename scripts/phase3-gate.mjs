// Phase 3 gate: a customers + orders dataset yields privacy and integrity
// findings in one report, with no raw personal values.
//
//   pnpm build && node scripts/phase3-gate.mjs
//
// Runs the built packages on examples/customers-orders twice, then checks the
// report: both domains have failed findings, field detections carry
// confidence, missing facts give "unknown", the runs are byte-identical, and
// no personal value from the input files appears anywhere in the JSON or
// text report.
import { createReadStream, readFileSync } from 'node:fs';
import { Engine, canonicalJson, csvDataset, formatReport, parseJson } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';
import { detectPersonalData, registerPrivacy } from '@worldcheck/privacy';
import { registerQuality } from '@worldcheck/quality';

const dir = new URL('../examples/customers-orders/', import.meta.url);
const file = (name) => new URL(name, dir);
let failures = 0;
function check(ok, label) {
  console.log(`   ${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

async function run() {
  const customers = await csvDataset('customers', createReadStream(file('customers.csv')));
  const orders = await csvDataset('orders', createReadStream(file('orders.csv')));
  const context = parseJson(readFileSync(file('context.json'), 'utf8'));
  const engine = new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') });
  registerQuality(engine);
  registerPrivacy(engine);
  registerIntegrity(engine);
  const report = await engine.evaluate(
    { datasets: [customers, orders] },
    { ...context, asOf: '2026-12-21' },
  );
  return { report, customers, orders };
}

const first = await run();
const second = await run();
const { report, customers, orders } = first;
const json = JSON.stringify(report);
const text = formatReport(report);

console.log('== Findings');
for (const f of report.findings.filter((x) => x.domain !== 'quality')) {
  console.log(`   ${f.outcome.padEnd(15)}${f.ruleId}`);
}

console.log('== Checks');
const failed = (domain) =>
  report.findings.filter((f) => f.domain === domain && f.outcome === 'fail');
check(
  failed('privacy').length > 0,
  `privacy findings in the report (${failed('privacy').length} failed)`,
);
check(
  failed('integrity').length > 0,
  `integrity findings in the same report (${failed('integrity').length} failed)`,
);
const byId = Object.fromEntries(report.findings.map((f) => [f.ruleId, f]));
check(byId['integrity.references.orphans']?.outcome === 'fail', 'orphaned order found');
check(byId['privacy.payment-cards.unmasked']?.outcome === 'fail', 'stored card number found');
check(byId['privacy.free-text.personal-data']?.outcome === 'fail', 'personal data in notes found');
check(
  byId['privacy.government-ids.basis']?.outcome === 'unknown' &&
    byId['privacy.government-ids.basis']?.missingFacts?.includes('privacy.governmentIdBasis'),
  'missing fact gives "unknown", naming the fact',
);
const detections = byId['privacy.inventory.declared']?.evidence ?? [];
check(
  detections.length > 0 && detections.every((e) => typeof e.confidence === 'number' && e.category),
  'detections carry a category and a confidence score',
);
check(
  report.inputs.length === 2 &&
    report.inputs.every((i) => /^sha256:[0-9a-f]{64}$/.test(i.fingerprint)),
  'report fingerprints both inputs',
);
check(canonicalJson(first.report) === canonicalJson(second.report), 'repeat run is byte-identical');
check(
  text.includes('They are not legal') || text.replace(/\s+/g, ' ').includes('not legal advice'),
  'disclaimer present',
);

// Every personal value in the input: all values of detected fields, plus
// whatever was found inside free text.
const detection = detectPersonalData([customers, orders]);
const raw = new Set();
for (const field of detection.fields) {
  const ds = field.dataset === 'customers' ? customers : orders;
  for (const record of ds.records) {
    const v = record[field.path];
    if ((typeof v === 'string' && v.trim().length >= 4) || typeof v === 'number')
      raw.add(String(v).trim());
  }
}
for (const e of detection.embedded) raw.add(e.text);
const leaked = [...raw].filter((v) => json.includes(v) || text.includes(v));
check(raw.size > 30, `collected ${raw.size} personal values from the input`);
check(
  leaked.length === 0,
  `no raw personal value in the JSON or text report${leaked.length ? `: ${leaked.length} leaked` : ''}`,
);

console.log(failures === 0 ? '\nPhase 3 gate: PASSED' : `\nPhase 3 gate: FAILED (${failures})`);
process.exitCode = failures === 0 ? 0 : 1;
