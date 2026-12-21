/**
 * Guards for the core's non-negotiable constraints: no Node-only imports,
 * no dynamic code execution, no network access, no runtime dependencies.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const srcDir = new URL('../src/', import.meta.url);
const sources = readdirSync(srcDir)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: readFileSync(new URL(f, srcDir), 'utf8') }));

describe('core constraints', () => {
  it('imports only its own modules', () => {
    for (const { file, text } of sources) {
      const specifiers = [...text.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const s of specifiers) expect(`${file}: ${s}`).toMatch(/: \.\/[a-z-]+\.js$/);
    }
  });

  it('does not use dynamic code execution, network or Node globals', () => {
    const forbidden = [
      /\beval\s*\(/,
      /new\s+Function\s*\(/,
      /\bfetch\s*\(/,
      /XMLHttpRequest/,
      /WebSocket/,
      /\bimport\s*\(/,
      /\brequire\s*\(/,
      /\bprocess\./,
      /\bBuffer\b/,
      /__dirname/,
    ];
    for (const { file, text } of sources) {
      for (const pattern of forbidden)
        expect(`${file} ${pattern}: ${pattern.test(text)}`).toMatch(/false$/);
    }
  });

  it('has no runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies ?? {}).toEqual({});
  });
});
