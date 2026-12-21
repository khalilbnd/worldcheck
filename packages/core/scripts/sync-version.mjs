// Writes the package.json version into src/version.ts (run after `changeset version`).
import { readFileSync, writeFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const file = new URL('../src/version.ts', import.meta.url);
const source = readFileSync(file, 'utf8').replace(
  /export const ENGINE_VERSION = '[^']*';/,
  `export const ENGINE_VERSION = '${pkg.version}';`,
);
writeFileSync(file, source);
console.log(`ENGINE_VERSION = ${pkg.version}`);
