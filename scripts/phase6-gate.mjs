#!/usr/bin/env node
// Phase 6 gate: the launch checklist from the project plan.
//
//   node scripts/phase6-gate.mjs              checks everything that can be checked here
//   node scripts/phase6-gate.mjs --all-gates  also reruns the Phase 1 to 5 gates
//
// Needs built packages (pnpm build). Items that need a person (a legal
// review, reserving names, publishing) cannot be checked by a script: they are
// listed as PENDING with what is left to do, and never reported as done.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '1.0.0-rc.1';
const PACKAGES = ['core', 'quality', 'privacy', 'integrity', 'packs', 'report', 'cli'];
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const node = (args) =>
  execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });

const failures = [];
const pending = [];
const ok = (text) => console.log(`  OK       ${text}`);
const fail = (text) => {
  failures.push(text);
  console.log(`  FAIL     ${text}`);
};
const check = (cond, text) => (cond ? ok(text) : fail(text));
const later = (text, todo) => {
  pending.push(text);
  console.log(`  PENDING  ${text}\n           ${todo}`);
};
const section = (title) => console.log(`\n${title}`);

/* Repository files ------------------------------------------------------ */
section('Repository files');
for (const f of [
  'LICENSE',
  'README.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  'GOVERNANCE.md',
  'ROADMAP.md',
  'CHANGELOG.md',
  'RELEASING.md',
  '.github/CODEOWNERS',
  '.github/PULL_REQUEST_TEMPLATE.md',
  '.github/ISSUE_TEMPLATE/bug_report.yml',
  '.github/ISSUE_TEMPLATE/rule_correction.yml',
  '.github/ISSUE_TEMPLATE/new_rule.yml',
  '.github/dependabot.yml',
  '.github/workflows/release.yml',
]) {
  check(existsSync(join(ROOT, f)), f);
}
check(/Apache License[\s\S]*Version 2\.0/.test(read('LICENSE')), 'LICENSE is Apache 2.0');
if (read('CODE_OF_CONDUCT.md').includes('[INSERT CONTACT METHOD]')) {
  later(
    'Code of conduct contact',
    'CODE_OF_CONDUCT.md still has the [INSERT CONTACT METHOD] placeholder.',
  );
} else ok('Code of conduct has a contact');

/* 1. Name ------------------------------------------------------------------ */
section('1. Name, npm scope and GitHub organization confirmed and reserved');
later(
  'Name and npm scope',
  'Decide after a trademark search (ADR-005); create the @worldcheck npm organization; decide on a GitHub organization.',
);

/* 2. Exit gates -------------------------------------------------------------- */
section('2. All v1.0 exit gates passed');
if (process.argv.includes('--all-gates')) {
  for (const [name, args] of [
    ['Phase 1', ['packages/core/scripts/phase1-gate.mjs']],
    ['Phase 2', ['scripts/alpha-smoke.mjs']],
    ['Phase 3', ['scripts/phase3-gate.mjs']],
    ['Phase 4', ['scripts/phase4-gate.mjs']],
    ['Phase 5', ['scripts/phase5-gate.mjs']],
  ]) {
    try {
      node(args);
      ok(`${name} gate`);
    } catch {
      fail(`${name} gate`);
    }
  }
} else {
  console.log('  (Phase 1 to 5 gates run in CI on every push; add --all-gates to run them here.)');
}
for (const [name, script] of [
  ['Security scan of built packages', 'scripts/security-scan.mjs'],
  ['Dependency licenses', 'scripts/license-check.mjs'],
  ['Package size budgets', 'scripts/size-check.mjs'],
  ['Browser bundle smoke test', 'scripts/bundle-smoke.mjs'],
]) {
  try {
    node([script]);
    ok(name);
  } catch (error) {
    fail(
      `${name}: ${
        String(error.stderr ?? error.message)
          .trim()
          .split('\n')[0]
      }`,
    );
  }
}
try {
  node(['packages/packs/scripts/seal-packs.mjs', '--check']);
  ok('Rule packs are sealed');
} catch {
  fail('Rule packs are sealed');
}

/* 3. Threat model ------------------------------------------------------------ */
section('3. Threat model written and reviewed');
const security = read('SECURITY.md');
check(
  ['### Assets', '### Entry points', '### Attacker goals and controls', '### Known limits'].every(
    (h) => security.includes(h),
  ),
  'SECURITY.md has assets, entry points, attacker goals and known limits',
);
check(
  existsSync(join(ROOT, 'docs/guide/security-review.md')),
  'Security review against the threat table',
);
later(
  'Threat model reviewed by a second person',
  'Someone other than the authors reviews SECURITY.md and docs/guide/security-review.md.',
);
later('Private vulnerability reporting', 'Turn it on in the repository settings (Code security).');

/* 4. Pack reviews ------------------------------------------------------------ */
section('4. Algeria and GDPR packs reviewed by a second person; statuses recorded');
for (const id of ['gdpr', 'dz-18-07']) {
  const manifest = JSON.parse(read(`packages/packs/packs/${id}/pack.json`));
  const reviewed = Array.isArray(manifest.reviews) && manifest.reviews.length > 0;
  if (reviewed)
    ok(`${id}: ${manifest.reviews.length} review(s) recorded, status ${manifest.status}`);
  else
    later(
      `${id} pack review`,
      `Status is ${manifest.status}; no review recorded yet. Needs a reviewer who knows the law.`,
    );
}

/* 5. Disclaimer ------------------------------------------------------------- */
section('5. Disclaimer present in README, CLI output and HTML report');
check(/not legal advice/i.test(read('README.md')), 'README');
const example = join('examples', 'customers', 'customers.csv');
let cliOut = '';
try {
  cliOut = node(['packages/cli/dist/bin.mjs', 'check', example]);
} catch (error) {
  cliOut = String(error.stdout ?? '');
}
// The text report wraps long lines, so compare with line breaks removed.
check(/not legal advice/i.test(cliOut.replace(/\s+/g, ' ')), 'CLI text report');
let html = '';
try {
  html = node(['packages/cli/dist/bin.mjs', 'check', example, '-f', 'html']);
} catch (error) {
  html = String(error.stdout ?? '');
}
check(
  /not legal advice/i.test(html) && !/<script/i.test(html),
  'HTML report (and no scripts in it)',
);

/* 6. Publish ---------------------------------------------------------------- */
section('6. Packages published with provenance; installs verified in a clean project');
for (const p of PACKAGES) {
  const pkg = JSON.parse(read(`packages/${p}/package.json`));
  check(pkg.version === VERSION, `${pkg.name} is ${pkg.version}`);
}
check(
  read('packages/core/src/version.ts').includes(`'${VERSION}'`),
  `ENGINE_VERSION is ${VERSION}`,
);
check(read('packages/cli/src/version.ts').includes(`'${VERSION}'`), `CLI_VERSION is ${VERSION}`);
check(
  JSON.parse(read('.changeset/pre.json')).tag === 'rc',
  'Changesets is in pre-release mode "rc"',
);
for (const id of ['gdpr', 'dz-18-07', 'us-ca-ccpa', 'br-lgpd']) {
  const range = JSON.parse(read(`packages/packs/packs/${id}/pack.json`)).requires.engine;
  check(range === '>=1.0.0-rc.1 <2.0.0', `${id} requires engine ${range}`);
}
check(
  read('.github/workflows/release.yml').includes('--provenance'),
  'Release workflow publishes with --provenance',
);
console.log('  (The Phase 2 gate installs the packed packages in a clean project; it runs in CI.)');
later(
  'Publish to npm',
  'Needs your approval: 2FA, NPM_TOKEN or trusted publishing, then the Release workflow (RELEASING.md).',
);

/* 7. Docs ------------------------------------------------------------------- */
section('7. Documentation site live with quick start and rule-writing guide');
const sidebar = read('docs/.vitepress/config.mts');
for (const page of [
  'getting-started',
  'data-quality',
  'rule-packs',
  'api-stability',
  'benchmarks',
  'security-review',
]) {
  check(
    existsSync(join(ROOT, `docs/guide/${page}.md`)) && sidebar.includes(`/guide/${page}`),
    `docs/guide/${page}.md, in the sidebar`,
  );
}
check(existsSync(join(ROOT, 'docs/dist/index.html')), 'Site builds (docs/dist)');
later(
  'Site live',
  'Choose hosting (for example GitHub Pages, which needs a public repository or a paid plan) and deploy docs/dist.',
);

/* 8. Starter issues ---------------------------------------------------------- */
section('8. 10 starter issues labeled "good first rule"');
const issues = readdirSync(join(ROOT, '.github/starter-issues')).filter((f) => f.endsWith('.md'));
const labelled = issues.filter((f) =>
  read(`.github/starter-issues/${f}`).includes('good first rule'),
);
check(
  issues.length === 10 && labelled.length === 10,
  `${labelled.length} issue drafts labelled "good first rule"`,
);
later(
  'Starter issues on GitHub',
  'Needs your approval: node scripts/create-starter-issues.mjs --create',
);

/* 9. Benchmarks ------------------------------------------------------------- */
section('9. Benchmarks published with the hardware used');
const results = JSON.parse(read('benchmarks/results.json'));
const budgets = JSON.parse(read('benchmarks/budgets.json')).budgets;
check(
  typeof results.hardware?.cpu === 'string' && results.hardware.cpu !== 'unknown',
  `Hardware recorded: ${results.hardware?.cpu}`,
);
for (const rows of [100000, 1000000]) {
  const r = results.results.find((x) => x.rows === rows);
  const b = budgets[String(rows)];
  check(
    r !== undefined &&
      r.recordsPerSecond >= b.minRecordsPerSecond &&
      r.peakRssMiB <= b.maxPeakRssMiB &&
      r.timedOut.length === 0,
    r === undefined
      ? `${rows} rows: no result`
      : `${rows.toLocaleString('en')} rows: ${r.recordsPerSecond.toLocaleString('en')} records/s, ${r.peakRssMiB} MiB, within budget`,
  );
}
check(
  read('docs/guide/benchmarks.md').includes(
    results.hardware.cpu.replace(' with Radeon Graphics', ''),
  ),
  'Benchmarks page names the hardware',
);

/* 10. Release notes ---------------------------------------------------------- */
section('10. Release notes and a launch post written');
check(
  existsSync(join(ROOT, `docs/launch/release-notes-${VERSION}.md`)),
  `docs/launch/release-notes-${VERSION}.md`,
);
check(existsSync(join(ROOT, 'docs/launch/launch-post.md')), 'docs/launch/launch-post.md');
check(read('CHANGELOG.md').includes(`## ${VERSION}`), `CHANGELOG.md has ${VERSION}`);

/* Summary --------------------------------------------------------------------- */
console.log(
  `\nPhase 6 gate: ${failures.length === 0 ? 'PASSED' : 'FAILED'}: ${failures.length} failed, ${pending.length} pending for a person.`,
);
if (pending.length > 0) console.log(`Pending: ${pending.join('; ')}.`);
process.exit(failures.length === 0 ? 0 : 1);
