import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_VERSION,
  canonicalJson,
  compareSemver,
  explainStatus,
  isSemver,
  listFactKeys,
  lookupFact,
  overallStatus,
} from '../src/index.js';
import type { Finding } from '../src/index.js';

describe('semver', () => {
  it('validates versions', () => {
    expect(isSemver('1.2.3')).toBe(true);
    expect(isSemver('1.2.3-rc.1+build.5')).toBe(true);
    expect(isSemver('01.2.3')).toBe(false);
    expect(isSemver('1.2')).toBe(false);
  });

  it('orders by precedence', () => {
    const sorted = [
      '1.0.0',
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '0.9.9',
      '1.10.0',
      '1.2.0',
      '2.0.0',
    ].sort(compareSemver);
    expect(sorted).toEqual([
      '0.9.9',
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
      '1.2.0',
      '1.10.0',
      '2.0.0',
    ]);
    expect(compareSemver('1.0.0+a', '1.0.0+b')).toBe(0);
    expect(compareSemver('1.0.0-a', '1.0.0-a')).toBe(0);
    expect(() => compareSemver('x', '1.0.0')).toThrow(/Not a semantic version: x/);
    expect(() => compareSemver('1.0.0', 'y')).toThrow(/Not a semantic version: y/);
  });
});

describe('facts', () => {
  const facts = JSON.parse(
    '{"org":{"name":"Acme","dpo":null,"tags":["a"],"empty":{}},"flag":false,"__proto__":{"x":1}}',
  ) as Record<string, never>;

  it('looks up own properties only', () => {
    expect(lookupFact(facts, 'org.name')).toBe('Acme');
    expect(lookupFact(facts, 'flag')).toBe(false);
    expect(lookupFact(facts, 'org.dpo')).toBeUndefined();
    expect(lookupFact(facts, 'org.tags.0')).toBeUndefined();
    expect(lookupFact(facts, 'org.missing')).toBeUndefined();
    expect(lookupFact(facts, 'org.toString')).toBeUndefined();
    expect(lookupFact(facts, '__proto__.x')).toBeUndefined();
    expect(lookupFact(facts, 'bad key')).toBeUndefined();
    expect(lookupFact(undefined, 'a')).toBeUndefined();
    expect(lookupFact({ a: undefined as never }, 'a')).toBeUndefined();
  });

  it('lists supplied leaf keys without values', () => {
    expect(listFactKeys(facts)).toEqual(['flag', 'org.empty', 'org.name', 'org.tags']);
    expect(listFactKeys(undefined)).toEqual([]);
    expect(listFactKeys({ a: { b: { c: 1 } } }, 1)).toEqual(['a.b']);
  });
});

describe('canonicalJson', () => {
  it('sorts keys and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: [true, null, undefined], c: undefined, d: 'x' })).toBe(
      '{"a":[true,null,null],"b":1,"d":"x"}',
    );
  });

  it('is independent of key insertion order', () => {
    expect(canonicalJson({ x: { b: 2, a: 1 } })).toBe(canonicalJson({ x: { a: 1, b: 2 } }));
  });

  it('refuses values JSON cannot represent', () => {
    expect(() => canonicalJson(Number.NaN)).toThrow(/non-finite/);
    expect(() => canonicalJson(() => 1)).toThrow(/type function/);
    const loop: Record<string, unknown> = {};
    loop['self'] = loop;
    expect(() => canonicalJson(loop)).toThrow(/circular/);
    const shared = { a: 1 };
    expect(canonicalJson([shared, shared])).toBe('[{"a":1},{"a":1}]');
  });
});

describe('report status', () => {
  const f = (outcome: Finding['outcome'], code?: string): Finding =>
    ({ outcome, reason: code === undefined ? undefined : { code } }) as Finding;

  it('derives the overall status', () => {
    expect(overallStatus([f('pass'), f('fail')])).toBe('fail');
    expect(overallStatus([f('pass'), f('unknown')])).toBe('review_required');
    expect(overallStatus([f('pass'), f('not_assessed', 'timeout')])).toBe('review_required');
    expect(overallStatus([f('pass'), f('not_assessed', 'excluded_draft')])).toBe('pass');
    expect(overallStatus([f('not_assessed')])).toBe('not_assessed');
    expect(overallStatus([f('not_applicable')])).toBe('not_assessed');
    expect(explainStatus('pass')).toMatch(/not a statement of legal compliance/);
  });
});

describe('version', () => {
  it('matches package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };
    expect(ENGINE_VERSION).toBe(pkg.version);
  });
});
