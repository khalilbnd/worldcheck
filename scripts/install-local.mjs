// Installs the WorldCheck packages built in this clone into another project,
// as `npm install` will once they are published.
//
//   pnpm install && pnpm build
//   node scripts/install-local.mjs <project-folder>
//
// Packs every publishable package with `pnpm pack` (which turns workspace:
// ranges into real versions) and installs the tarballs with npm as dev
// dependencies of the project. The folder is created if needed, and gets a
// package.json if it has none. Nothing is published or downloaded from the
// WorldCheck side; npm may fetch third-party dependencies from its registry.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGES = ['core', 'quality', 'privacy', 'integrity', 'packs', 'report', 'cli'];

const root = fileURLToPath(new URL('..', import.meta.url));
const quote = (path) => `"${path}"`;

// pnpm and npm are .cmd shims on Windows, so they run through the shell; every
// argument is a fixed word or a quoted path made by this script.
function run(command, cwd, quiet) {
  execSync(command, { cwd, stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'] });
}

export function installLocal(target, { quiet = false } = {}) {
  const missing = PACKAGES.filter((p) => !existsSync(join(root, 'packages', p, 'dist')));
  if (missing.length > 0) {
    throw new Error(`Not built: ${missing.join(', ')}. Run "pnpm install && pnpm build" first.`);
  }
  const project = resolve(target);
  mkdirSync(project, { recursive: true });
  if (!existsSync(join(project, 'package.json'))) {
    writeFileSync(
      join(project, 'package.json'),
      `${JSON.stringify({ name: 'worldcheck-project', private: true }, null, 2)}\n`,
    );
  }
  const packs = mkdtempSync(join(tmpdir(), 'worldcheck-packs-'));
  try {
    for (const pkg of PACKAGES) {
      run(`pnpm pack --pack-destination ${quote(packs)}`, join(root, 'packages', pkg), true);
    }
    const tarballs = readdirSync(packs)
      .filter((f) => f.endsWith('.tgz'))
      .map((f) => quote(join(packs, f)));
    run(`npm install --save-dev --no-audit --no-fund ${tarballs.join(' ')}`, project, quiet);
  } finally {
    rmSync(packs, { recursive: true, force: true });
  }
  return project;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (target === undefined) {
    console.error('Usage: node scripts/install-local.mjs <project-folder>');
    process.exit(2);
  }
  try {
    const project = installLocal(target);
    console.log(
      `\nInstalled WorldCheck into ${project}. Try:\n  cd ${target}\n  npx worldcheck --version`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
