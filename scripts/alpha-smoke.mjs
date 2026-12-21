// Phase 2 gate: install the built alpha packages into a clean project and
// validate the sample customer file.
//
//   pnpm build && node scripts/alpha-smoke.mjs
//
// Packs @worldcheck/core and @worldcheck/quality with `pnpm pack` (which turns
// workspace: ranges into real versions), installs the tarballs with npm into a
// fresh temporary directory outside the workspace, copies examples/customers
// there and runs it. Nothing is published.
import { execSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'worldcheck-alpha-'));
const packs = join(work, 'packs');
const app = join(work, 'app');
const coreVersion = JSON.parse(
  readFileSync(join(root, 'packages', 'core', 'package.json'), 'utf8'),
).version;
let failures = 0;

// pnpm and npm are .cmd shims on Windows, so they run through the shell; every
// argument is a fixed word or a quoted path made by this script.
function run(command, cwd) {
  execSync(command, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}
const quote = (path) => `"${path}"`;
function check(ok, label) {
  console.log(`   ${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

try {
  console.log(`== Packing into ${packs}`);
  for (const pkg of ['core', 'quality'])
    run(`pnpm pack --pack-destination ${quote(packs)}`, join(root, 'packages', pkg));
  const tarballs = readdirSync(packs).filter((f) => f.endsWith('.tgz'));
  console.log(`   ${tarballs.join(', ')}`);

  console.log('== Installing into a clean project');
  cpSync(join(root, 'examples', 'customers'), app, { recursive: true });
  writeFileSync(
    join(app, 'package.json'),
    JSON.stringify({ name: 'alpha-smoke', private: true, type: 'module' }, null, 2),
  );
  run(
    `npm install --no-audit --no-fund ${tarballs.map((t) => quote(join(packs, t))).join(' ')}`,
    app,
  );

  console.log('== Running: node validate.mjs customers.csv\n');
  const result = spawnSync(process.execPath, ['validate.mjs', 'customers.csv'], {
    cwd: app,
    encoding: 'utf8',
  });
  const out = result.stdout;
  console.log(out.replace(/^/gm, '   | '));
  if (result.stderr) console.error(result.stderr);

  console.log('== Checks');
  check(result.status === 1, 'exit code 1 because rules failed');
  check(out.startsWith('WorldCheck report: FAIL'), 'readable report header');
  check(out.includes(`@worldcheck/core ${coreVersion}`), `report names engine ${coreVersion}`);
  check(out.includes('FAILED ('), 'failed findings are listed');
  check(out.includes('quality.email.format'), 'built-in quality rules ran');
  check(out.includes('example.customers.status-values'), 'declarative rules from rules.json ran');
  const flat = out.replace(/\s+/g, ' ');
  check(flat.includes('They are not legal advice'), 'disclaimer present');
  const raw = ['sara.haddad(at)example.com', '0555-123-456', 'Ait Ali', 'www.weber.example'];
  check(
    raw.every((v) => !out.includes(v)),
    'no raw customer values in the report',
  );
} catch (error) {
  console.error(error);
  failures++;
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(failures === 0 ? '\nPhase 2 gate: PASSED' : `\nPhase 2 gate: FAILED (${failures})`);
process.exitCode = failures === 0 ? 0 : 1;
