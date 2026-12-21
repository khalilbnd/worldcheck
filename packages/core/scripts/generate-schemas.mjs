// Generates JSON Schemas for the public data contracts from src/types.ts.
// Usage: node scripts/generate-schemas.mjs [--check]
//   --check  fails if the committed schemas differ from freshly generated ones.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createGenerator } from 'ts-json-schema-generator';
import { SCHEMA_TYPES } from './schema-config.mjs';

const root = new URL('..', import.meta.url);
const check = process.argv.includes('--check');

export function generateSchema(type) {
  const generator = createGenerator({
    path: fileURLToPath(new URL('src/types.ts', root)),
    tsconfig: fileURLToPath(new URL('tsconfig.src.json', root)),
    type,
    expose: 'export',
    topRef: true,
    jsDoc: 'extended',
    sortProps: true,
    additionalProperties: false,
    skipTypeCheck: true,
  });
  const schema = generator.createSchema(type);
  const id = type.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  return { $id: `urn:worldcheck:schema:${id}:1.0`, ...schema };
}

const outDir = new URL('schemas/', root);
mkdirSync(outDir, { recursive: true });
let stale = 0;
for (const { type, file } of SCHEMA_TYPES) {
  const text = `${JSON.stringify(generateSchema(type), null, 2)}\n`;
  const target = new URL(file, outDir);
  if (check) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8');
    } catch {
      // Missing file: treated as out of date below.
    }
    if (current !== text) {
      console.error(`Schema out of date: schemas/${file} (run pnpm schemas)`);
      stale++;
    }
  } else {
    writeFileSync(target, text);
    console.log(`wrote schemas/${file}`);
  }
}
if (stale > 0) process.exit(1);
