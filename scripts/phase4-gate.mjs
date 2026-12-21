// Phase 4 gate: the same dataset evaluated for the EU and for Algeria gives
// different, correctly referenced findings, and every rule traces to a source.
//
//   pnpm build && node scripts/phase4-gate.mjs
//
// Loads every built-in pack through the validating loader (hash-checked),
// evaluates examples/customers-orders with the same facts for EU and DZ, and
// checks applicability, outcomes, references, lifecycle, pins, pack tests and
// tamper detection.
import { createReadStream, readFileSync } from 'node:fs';
import { Engine, canonicalJson, csvDataset, formatReport, parseJson } from '@worldcheck/core';
import {
  BUILTIN_PACK_FILES,
  BUILTIN_PACK_IDS,
  PackError,
  loadBuiltinPack,
  loadPack,
  registerPack,
  runPackTests,
  withPackPins,
} from '@worldcheck/packs';
import { registerPrivacy } from '@worldcheck/privacy';

const data = new URL('../examples/customers-orders/', import.meta.url);
const facts = parseJson(
  readFileSync(new URL('../examples/jurisdictions/facts.json', import.meta.url), 'utf8'),
);
let failures = 0;
function check(ok, label) {
  console.log(`   ${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

const packs = BUILTIN_PACK_IDS.map((id) => loadBuiltinPack(id));
const byPack = Object.fromEntries(packs.map((p) => [p.manifest.id, p]));
const newEngine = () =>
  registerPrivacy(new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') }));

async function evaluate(jurisdiction, includeDraft = true) {
  const customers = await csvDataset('customers', createReadStream(new URL('customers.csv', data)));
  const orders = await csvDataset('orders', createReadStream(new URL('orders.csv', data)));
  const engine = newEngine();
  for (const pack of packs) registerPack(engine, pack);
  return engine.evaluate(
    { datasets: [customers, orders] },
    withPackPins({ jurisdictions: [jurisdiction], facts, asOf: '2026-12-21' }, packs),
    { tags: packs.map((p) => `pack:${p.manifest.id}`), includeDraft },
  );
}

const eu = await evaluate('EU');
const dz = await evaluate('DZ');
const applicable = (report, prefix) =>
  report.findings.filter((f) => f.ruleId.startsWith(prefix) && f.outcome !== 'not_applicable');
const show = (report, label) => {
  console.log(`== ${label}: ${report.status}`);
  for (const f of report.findings.filter((x) => x.outcome !== 'not_applicable')) {
    const refs = f.references.map((r) => `${r.source} ${r.citation}`).join('; ');
    console.log(`   ${f.outcome.padEnd(15)}${f.ruleId.padEnd(42)}${refs}`);
  }
};
show(eu, 'EU');
show(dz, 'DZ');

console.log('== Checks');
check(
  applicable(eu, 'gdpr.').length > 0 && applicable(eu, 'dz-18-07.').length === 0,
  `EU run applies GDPR rules only (${applicable(eu, 'gdpr.').length} applicable)`,
);
check(
  applicable(dz, 'dz-18-07.').length > 0 && applicable(dz, 'gdpr.').length === 0,
  `DZ run applies Law 18-07 rules only (${applicable(dz, 'dz-18-07.').length} applicable)`,
);
check(
  applicable(eu, 'us-ca-ccpa.').length + applicable(eu, 'br-lgpd.').length === 0,
  'California and Brazil packs do not apply to either run',
);
const outcomes = (r) =>
  canonicalJson(r.findings.map((f) => [f.ruleId, f.outcome, f.missingFacts ?? []]));
check(
  outcomes(eu) !== outcomes(dz) && eu.status !== dz.status,
  `findings differ (EU ${eu.status}, DZ ${dz.status})`,
);
const transfer = dz.findings.find((f) => f.ruleId === 'dz-18-07.transfer-authorisation');
const euTransfer = eu.findings.find((f) => f.ruleId === 'gdpr.transfer-safeguards');
check(
  euTransfer?.outcome === 'pass' &&
    transfer?.outcome === 'unknown' &&
    transfer.missingFacts?.includes('dz.anpdp.transferAuthorisation'),
  'same transfer facts: SCCs meet the GDPR rule; Algeria still needs an ANPDP authorisation (unknown)',
);

function referencedCorrectly(report) {
  return applicable(report, '').every((f) => {
    const pack = byPack[f.ruleId.split('.')[0]];
    const sources = new Map(pack.manifest.sources.map((s) => [s.id, s]));
    return (
      f.references.length > 0 &&
      f.references.every(
        (r) => sources.has(r.source) && r.citation && r.url === sources.get(r.source).url,
      )
    );
  });
}
check(
  referencedCorrectly(eu) && referencedCorrectly(dz),
  "every applicable finding cites its pack's source, article and link",
);
const euSources = new Set(applicable(eu, '').flatMap((f) => f.references.map((r) => r.source)));
const dzSources = new Set(applicable(dz, '').flatMap((f) => f.references.map((r) => r.source)));
check(
  [...euSources].join() === 'gdpr' && [...dzSources].join() === 'law-18-07',
  'EU findings cite only the GDPR; DZ findings cite only Law 18-07',
);

const allRules = packs.flatMap((p) => p.rules.map((r) => ({ pack: p, rule: r })));
check(
  allRules.every(
    ({ pack, rule }) =>
      rule.references.length > 0 &&
      rule.references.every(
        (r) =>
          pack.manifest.sources.some((s) => s.id === r.source && s.url.startsWith('https://')) &&
          r.citation,
      ),
  ),
  `all ${allRules.length} rules in ${packs.length} packs trace to a cited, linked source`,
);
check(
  packs.every((p) => p.manifest.status === 'draft') &&
    allRules.every(({ rule }) => rule.status === 'draft'),
  'every pack and rule is marked draft',
);
check(
  [...eu.findings, ...dz.findings].every((f) => f.lifecycle === 'draft') &&
    formatReport(dz).includes('Rule status: draft') &&
    formatReport(eu).includes('from draft rules that have not been reviewed'),
  'reports show the draft status and warn about unreviewed rules',
);
const excluded = await evaluate('EU', false);
check(
  excluded.findings.every(
    (f) => f.outcome === 'not_assessed' && f.reason?.code === 'excluded_draft',
  ),
  'without includeDraft, draft rules are not assessed',
);
check(
  canonicalJson(eu.rulesets) ===
    canonicalJson({
      'br-lgpd': '0.1.0',
      'dz-18-07': '0.1.0',
      gdpr: '0.1.0',
      'us-ca-ccpa': '0.1.0',
    }),
  'report records the pack versions used',
);
check(canonicalJson(await evaluate('DZ')) === canonicalJson(dz), 'repeat run is byte-identical');

let packTests = 0;
let packTestFailures = 0;
for (const pack of packs) {
  for (const r of await runPackTests(pack, newEngine)) {
    packTests++;
    if (!r.ok) packTestFailures++;
  }
}
check(packTestFailures === 0, `all ${packTests} pack test expectations hold`);

const gdprFiles = BUILTIN_PACK_FILES.gdpr;
const tampered = structuredClone(gdprFiles.files['rules.json']);
tampered[0].severity = 'low';
let refused = false;
try {
  loadPack({ manifest: gdprFiles.manifest, files: { ...gdprFiles.files, 'rules.json': tampered } });
} catch (error) {
  refused =
    error instanceof PackError && error.problems.some((p) => p.includes('does not match its hash'));
}
check(refused, 'a pack edited after sealing is refused (hash check)');
let pinRefused = false;
try {
  loadBuiltinPack('gdpr', { version: '0.2.0' });
} catch (error) {
  pinRefused = error instanceof PackError;
}
check(pinRefused, 'a pack that does not match its version pin is refused');

console.log(failures === 0 ? '\nPhase 4 gate: PASSED' : `\nPhase 4 gate: FAILED (${failures})`);
process.exitCode = failures === 0 ? 0 : 1;
