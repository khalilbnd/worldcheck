#!/usr/bin/env node
// Fails when a dependency has a license outside the allowed list. Runtime
// dependencies ship to users, so they must be permissive; development tools
// may also be MPL-2.0 (file-level copyleft, never bundled into our packages),
// and OFL-1.1 for the documentation site's fonts (free to use and embed; only
// selling the fonts on their own is forbidden).
//
//   node scripts/license-check.mjs
import { execSync } from 'node:child_process';

const PERMISSIVE = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
];
const DEV_ONLY = ['MPL-2.0', 'CC-BY-4.0', 'Python-2.0', 'OFL-1.1'];

function licenses(prod) {
  // A fixed command string: nothing user-supplied reaches the shell.
  const out = execSync(`pnpm licenses list -r --json${prod ? ' --prod' : ''}`, {
    encoding: 'utf8',
  });
  return JSON.parse(out);
}

const problems = [];
const summary = [];
for (const [prod, allowed] of [
  [true, PERMISSIVE],
  [false, [...PERMISSIVE, ...DEV_ONLY]],
]) {
  const byLicense = licenses(prod);
  let count = 0;
  for (const [license, deps] of Object.entries(byLicense)) {
    count += deps.length;
    // "(MIT OR Apache-2.0)" is fine when any one choice is allowed.
    const choices = license.replace(/[()]/g, '').split(/\s+OR\s+/);
    if (!choices.some((c) => allowed.includes(c.trim()))) {
      for (const d of deps)
        problems.push(`${d.name}@${d.versions.join('/')}: ${license}${prod ? ' (runtime)' : ''}`);
    }
  }
  summary.push(`${count} ${prod ? 'runtime' : 'total'}`);
}

if (problems.length > 0) {
  console.error(`Dependencies with licenses that are not allowed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`License check: ${summary.join(', ')} dependencies, all licenses allowed.`);
