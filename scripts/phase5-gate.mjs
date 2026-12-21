// Phase 5 gate: a newcomer reaches a first report in under 10 minutes using
// only the docs.
//
//   pnpm build && node scripts/phase5-gate.mjs
//
// The gate follows docs/guide/getting-started.md literally, in a new empty
// folder outside the repository: it writes every file the page shows and runs
// every command it shows, in order, and checks that the output the page
// quotes is what the tool prints. A command the gate does not know is a
// failure, so the page cannot drift from what is tested. The `npm install`
// line installs the local build (scripts/install-local.mjs), because the
// packages are not published yet. It then runs the three examples with the
// installed CLI.
//
// "Under 10 minutes" is checked as: reading time of the page at 200 words a
// minute, plus 20 seconds for each command and file to type or paste, plus
// the time the commands really took.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installLocal } from './install-local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = readFileSync(join(root, 'docs', 'guide', 'getting-started.md'), 'utf8');
const started = Date.now();
let failures = 0;

function check(ok, label) {
  console.log(`   ${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

/** Splits the page into fenced blocks, skipping `::: tip` boxes. */
function blocks(markdown) {
  const result = [];
  const lines = markdown.split('\n');
  let inBox = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^:::\s*\w/.test(line)) inBox = true;
    else if (/^:::\s*$/.test(line)) inBox = false;
    const fence = /^```(\w+)?(?:\s+\[([^\]]+)\])?\s*$/.exec(line);
    if (fence === null) continue;
    const body = [];
    for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i]);
    if (!inBox) result.push({ lang: fence[1] ?? '', file: fence[2], body: body.join('\n') });
  }
  return result;
}

const cliEntry = (project) =>
  join(project, 'node_modules', '@worldcheck', 'cli', 'dist', 'bin.mjs');

function worldcheck(project, cwd, args) {
  // Same as `npx worldcheck …`, without npx's own prompts and lookups.
  const r = spawnSync(process.execPath, [cliEntry(project), ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, SOURCE_DATE_EPOCH: '' },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** Splits a command line into words; double quotes group words. */
function words(command) {
  return [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
}

const base = mkdtempSync(join(tmpdir(), 'worldcheck-newcomer-'));
let cwd = base;
let project;
let steps = 0;
const outputs = [];
const RAW = [
  '4111111111111111',
  'ana.silva@example.com',
  'karim.benali@example',
  '555 12 34 56',
  'Lea Martin',
];

try {
  console.log(`== Following docs/guide/getting-started.md in ${base}`);
  const all = blocks(page);
  for (let b = 0; b < all.length; b++) {
    const block = all[b];
    if (block.file !== undefined) {
      writeFileSync(join(cwd, block.file), `${block.body}\n`);
      steps++;
      console.log(`   wrote ${block.file}`);
      continue;
    }
    if (block.lang !== 'sh') continue;
    for (const raw of block.body.split('\n')) {
      const line = raw.replace(/\s+#.*$/, '').trim();
      if (line === '') continue;
      steps++;
      const w = words(line);
      if (w[0] === 'mkdir' && w.length === 2) mkdirSync(join(cwd, w[1]), { recursive: true });
      else if (w[0] === 'cd' && w.length === 2) cwd = resolve(cwd, w[1]);
      else if (line === 'npm init -y') {
        const r = spawnSync('npm init -y', { cwd, shell: true, encoding: 'utf8' });
        check(r.status === 0, 'npm init -y');
      } else if (line === 'npm install --save-dev @worldcheck/cli') {
        const t = Date.now();
        project = installLocal(cwd, { quiet: true });
        check(
          existsSync(cliEntry(project)),
          `npm install --save-dev @worldcheck/cli (local build, ${((Date.now() - t) / 1000).toFixed(0)} s)`,
        );
      } else if (w[0] === 'npx' && w[1] === 'worldcheck') {
        if (project === undefined) throw new Error('the page runs worldcheck before installing it');
        const r = worldcheck(project, cwd, w.slice(2));
        outputs.push({ line, ...r });
        // The next text block, if it comes before the next command, is the output the page promises.
        const next = all[b + 1];
        const promised = next !== undefined && next.lang === 'text' ? next.body : undefined;
        checkCommand(line, r, promised);
      } else {
        check(false, `the gate does not know the command "${line}"; teach it or change the page`);
      }
    }
  }

  console.log('== The first report');
  const html = join(cwd, 'report.html');
  check(existsSync(html), 'report.html was written');
  if (existsSync(html)) {
    const text = readFileSync(html, 'utf8');
    check(
      text.startsWith('<!DOCTYPE html>') && !/<script/i.test(text),
      'it is a self-contained page with no scripts',
    );
    check(!RAW.some((v) => text.includes(v)), 'it holds no raw personal values');
    check(text.includes('Not legal advice'), 'it carries the disclaimer');
  }
  const terminal = outputs.map((o) => o.out + o.err).join('\n');
  check(
    !RAW.some((v) => terminal.includes(v)),
    'no raw personal value was printed in the terminal',
  );
  check(existsSync(join(cwd, 'worldcheck.config.json')), 'init wrote worldcheck.config.json');

  console.log('== The three examples, with the installed CLI');
  const ex = (name) => join(root, 'examples', name);
  const expectations = [
    ['customers', ['check'], 1, 'WorldCheck report: FAIL'],
    ['customers-orders', ['check'], 1, 'WorldCheck report: FAIL'],
    ['jurisdictions', ['evaluate', '-j', 'EU'], 0, 'WorldCheck report: PASS'],
    ['jurisdictions', ['evaluate', '-j', 'DZ'], 1, 'WorldCheck report: REVIEW REQUIRED'],
  ];
  for (const [name, args, code, heading] of expectations) {
    const r = worldcheck(project, ex(name), args);
    check(
      r.code === code && r.out.startsWith(heading),
      `examples/${name}: worldcheck ${args.join(' ')} gives "${heading.slice(19)}", exit ${code}`,
    );
  }
  const audit = join(base, 'audit.jsonl');
  const saved = join(base, 'orders-report.json');
  worldcheck(project, ex('customers-orders'), ['check', '-o', saved, '--audit-log', audit]);
  const verified = worldcheck(project, ex('customers-orders'), [
    'verify',
    saved,
    '--audit-log',
    audit,
  ]);
  check(
    verified.code === 0 && verified.out.includes('the report matches its record'),
    'examples/customers-orders: the audit record verifies the saved report',
  );

  console.log('== Time for a newcomer');
  const prose = page.replace(/```[\s\S]*?```/g, ' ');
  const wordsOnPage = prose.split(/\s+/).filter(Boolean).length;
  const reading = (wordsOnPage / 200) * 60;
  const typing = steps * 20;
  const running = (Date.now() - started) / 1000;
  const total = reading + typing + running;
  console.log(
    `   reading ${wordsOnPage} words ≈ ${(reading / 60).toFixed(1)} min, ${steps} commands and files ≈ ${(typing / 60).toFixed(1)} min, running ≈ ${(running / 60).toFixed(1)} min`,
  );
  check(total < 600, `first report in about ${(total / 60).toFixed(1)} minutes (limit 10)`);
} catch (error) {
  check(false, `stopped: ${error instanceof Error ? error.message : String(error)}`);
}

function checkCommand(line, r, promised) {
  const sub = words(line)[2];
  const expected = sub === 'check' || sub === 'evaluate' ? [0, 1] : [0];
  check(expected.includes(r.code), `${line}  (exit ${r.code})`);
  if (r.code === 2 || r.code === 3) console.log(r.err.replace(/^/gm, '     | '));
  if (promised === undefined) return;
  const lines = promised
    .split('\n')
    .filter((l) => l.trim() !== '' && l.trim() !== '...' && !l.includes('…'));
  const missing = lines.filter((l) => !r.out.includes(l.trimEnd()));
  check(missing.length === 0, `  its output contains the ${lines.length} lines the page quotes`);
  for (const m of missing) console.log(`     missing: ${m}`);
}

console.log(failures === 0 ? '\nPhase 5 gate: PASSED' : `\nPhase 5 gate: FAILED (${failures})`);
process.exitCode = failures === 0 ? 0 : 1;
