#!/usr/bin/env node
// Creates the "good first rule" label and the starter issues in
// .github/starter-issues/ on GitHub. Needs the GitHub CLI (gh), logged in.
//
//   node scripts/create-starter-issues.mjs            show what would be created
//   node scripts/create-starter-issues.mjs --create   create them
//
// Issues whose title already exists in the repository are skipped, so the
// script is safe to run twice.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, '.github', 'starter-issues');
const create = process.argv.includes('--create');

const LABELS = [
  ['good first rule', '7057ff', 'A small, self-contained rule for a first contribution'],
  ['quality', '0e8a16', 'Data quality rules'],
];

const gh = (args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8' });

function parse(file) {
  const text = readFileSync(join(DIR, file), 'utf8').replace(/\r\n/g, '\n');
  const match = /^---\ntitle: '(.+)'\nlabels: \[(.+)\]\n---\n\n([\s\S]*)$/.exec(text);
  if (match === null) throw new Error(`${file}: expected front matter with title and labels`);
  return { title: match[1], labels: match[2].split(',').map((l) => l.trim()), body: match[3] };
}

const issues = readdirSync(DIR)
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map(parse);

const existing = new Set(
  JSON.parse(gh(['issue', 'list', '--state', 'all', '--limit', '500', '--json', 'title'])).map(
    (i) => i.title,
  ),
);

if (!create) {
  for (const i of issues) {
    console.log(
      `${existing.has(i.title) ? 'exists ' : 'new    '} ${i.title}  [${i.labels.join(', ')}]`,
    );
  }
  console.log('\nDry run. Add --create to create the labels and the new issues.');
  process.exit(0);
}

for (const [name, color, description] of LABELS) {
  gh(['label', 'create', name, '--color', color, '--description', description, '--force']);
}
const tmp = mkdtempSync(join(tmpdir(), 'worldcheck-issues-'));
try {
  for (const i of issues) {
    if (existing.has(i.title)) {
      console.log(`skipped (exists): ${i.title}`);
      continue;
    }
    const bodyFile = join(tmp, 'body.md');
    writeFileSync(bodyFile, i.body);
    const url = gh([
      'issue',
      'create',
      '--title',
      i.title,
      '--body-file',
      bodyFile,
      ...i.labels.flatMap((l) => ['--label', l]),
    ]);
    console.log(`created: ${url.trim()}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
