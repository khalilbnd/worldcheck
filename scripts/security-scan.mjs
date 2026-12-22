#!/usr/bin/env node
// Scans the built packages for code the project rules forbid: dynamic code
// execution, network access, child processes and telemetry. Source is linted
// for the same things; this checks what actually ships, including bundled
// dependencies.
//
//   node scripts/security-scan.mjs        needs `pnpm build` first
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = ['core', 'quality', 'privacy', 'integrity', 'packs', 'report', 'cli'];

const FORBIDDEN = [
  [/\beval\s*\(/, 'eval()'],
  [/\bnew\s+Function\s*\(/, 'new Function()'],
  [/\bFunction\s*\(\s*['"`]/, 'Function("...")'],
  [/\bimport\s*\(\s*[^'"`\s)]/, 'import() of a computed specifier'],
  [/\bfetch\s*\(/, 'fetch()'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bnavigator\.sendBeacon\b/, 'sendBeacon'],
  [
    /['"]node:(?:http|https|http2|net|tls|dgram|dns|child_process|worker_threads|vm)['"]/,
    'network, process or vm module',
  ],
  [
    /\brequire\s*\(\s*['"](?:http|https|net|tls|dgram|dns|child_process|vm)['"]/,
    'network, process or vm module',
  ],
];

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (/\.(?:c|m)?js$/.test(name)) out.push(path);
  }
  return out;
}

const problems = [];
let scanned = 0;
for (const pkg of PACKAGES) {
  const dist = join(ROOT, 'packages', pkg, 'dist');
  for (const file of files(dist)) {
    scanned++;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      // Comments may mention these words; code may not.
      const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
      for (const [pattern, what] of FORBIDDEN) {
        if (pattern.test(code)) problems.push(`${relative(ROOT, file)}:${i + 1}: ${what}`);
      }
    });
  }
}

// Third-party runtime dependencies ship with our packages: scan them too.
const runtime = JSON.parse(
  execSync('pnpm licenses list -r --prod --json', { cwd: ROOT, encoding: 'utf8' }),
);
const thirdParty = [];
for (const deps of Object.values(runtime)) {
  for (const dep of deps) {
    for (const path of dep.paths) {
      thirdParty.push(`${dep.name}@${dep.versions.join('/')}`);
      for (const file of files(path).filter(
        (f) => !/[\\/]node_modules[\\/].*[\\/]node_modules[\\/]/.test(relative(path, f)),
      )) {
        scanned++;
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, i) => {
          const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
          for (const [pattern, what] of FORBIDDEN) {
            if (pattern.test(code))
              problems.push(`${dep.name}/${relative(path, file)}:${i + 1}: ${what}`);
          }
        });
      }
    }
  }
}

if (scanned === 0) {
  console.error('No built files found. Run pnpm build first.');
  process.exit(2);
}
if (problems.length > 0) {
  console.error(`Forbidden code in built packages:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `Security scan: ${scanned} files (our packages and ${[...new Set(thirdParty)].join(', ')}), no eval, network, process or telemetry code.`,
);
