import { describe, expect, it } from 'vitest';
import {
  ContextValidationError,
  RuleValidationError,
  isIsoDate,
  validateContext,
  validateRule,
  type DeclarativeRule,
} from '../src/index.js';
import { codeRule, declarativeRule } from './helpers.js';

function issuesOf(input: unknown): string[] {
  try {
    validateRule(input);
  } catch (e) {
    if (e instanceof RuleValidationError) return e.issues.map((i) => `${i.path}: ${i.message}`);
    throw e;
  }
  return [];
}

describe('validateRule', () => {
  it('accepts a complete declarative rule and freezes a deep copy', () => {
    const input: DeclarativeRule = declarativeRule(
      'gdpr.art5.retention',
      { type: 'required', fields: ['a', 'b'], options: { strict: true } },
      {
        description: 'd',
        remediation: 'r',
        applicability: { jurisdictions: ['EU'], industries: ['health'], purposes: ['hr'] },
        effectiveFrom: '2018-05-25',
        effectiveUntil: '2030-01-01',
        references: [{ source: 'GDPR', citation: 'Art. 5(1)(e)', title: 't', url: 'https://x' }],
        requires: { facts: ['org.retention_days'] },
        dependsOn: ['other.rule'],
        timeoutMs: 1000,
        tags: ['t'],
        replacedBy: ['new.rule'],
      },
    );
    const rule = validateRule(input) as DeclarativeRule;
    expect(rule).toEqual(input);
    expect(rule).not.toBe(input);
    expect(Object.isFrozen(rule.check)).toBe(true);
    expect(Object.isFrozen(rule.check['options'])).toBe(true);
    expect(Object.isFrozen(rule.references)).toBe(true);
  });

  it('rejects non-objects', () => {
    expect(issuesOf(null)).toEqual([': must be an object']);
    expect(issuesOf([])).toEqual([': must be an object']);
  });

  it('reports every problem at once', () => {
    const issues = issuesOf({
      id: 'Bad Id',
      version: '1.0',
      domain: 'Quality',
      title: '',
      severity: 'urgent',
      status: 'live',
      extra: 1,
      description: 5,
      remediation: 'x'.repeat(10_001),
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        'extra: is not a known rule property',
        expect.stringMatching(/^id: must match/),
        'version: must be a semantic version',
        expect.stringMatching(/^domain: must match/),
        'title: must be a non-empty string',
        'description: must be a non-empty string',
        'remediation: is too long',
        expect.stringMatching(/^severity: must be one of/),
        expect.stringMatching(/^status: must be one of/),
        'check: a rule needs exactly one of "check" or "evaluate"',
      ]),
    );
  });

  it('requires id, version, domain and title', () => {
    expect(issuesOf({ severity: 'low', status: 'draft', evaluate: () => ({}) })).toEqual(
      expect.arrayContaining([
        'id: is required',
        'version: is required',
        'domain: is required',
        'title: is required',
      ]),
    );
  });

  it('checks applicability, dates, references, requirements and lists', () => {
    const issues = issuesOf({
      ...codeRule('a'),
      applicability: { jurisdictions: 'EU', regions: [], industries: [''], purposes: [1] },
      effectiveFrom: '2026-02-30',
      effectiveUntil: 'soon',
      references: [{ citation: 1 }, 'x'],
      requires: { facts: ['bad key!'] },
      dependsOn: ['a', 'Bad'],
      tags: 'x',
      replacedBy: [''],
      timeoutMs: 0,
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        'applicability.regions: is not a known applicability property',
        'applicability.jurisdictions: must be an array of strings',
        'applicability.industries[0]: must be a non-empty string',
        'applicability.purposes[0]: must be a non-empty string',
        'effectiveFrom: must be a valid date in YYYY-MM-DD form',
        'effectiveUntil: must be a valid date in YYYY-MM-DD form',
        'source: is required',
        'references[0].citation: must be a string',
        'references[1]: must be an object',
        expect.stringMatching(/^requires\.facts\[0\]: must match/),
        'dependsOn: must not contain the rule itself',
        expect.stringMatching(/^dependsOn\[1\]: must match/),
        'tags: must be an array of strings',
        'replacedBy[0]: must be a non-empty string',
        'timeoutMs: must be an integer from 1 to 600000',
      ]),
    );
    expect(issuesOf({ ...codeRule('a'), applicability: [] })).toEqual([
      'applicability: must be an object',
    ]);
    expect(issuesOf({ ...codeRule('a'), references: {} })).toEqual([
      'references: must be an array',
    ]);
    expect(issuesOf({ ...codeRule('a'), requires: 1 })).toEqual(['requires: must be an object']);
    expect(
      issuesOf({ ...codeRule('a'), effectiveFrom: '2026-01-02', effectiveUntil: '2026-01-01' }),
    ).toEqual(['effectiveUntil: must not be before effectiveFrom']);
  });

  it('needs exactly one of check or evaluate', () => {
    const base = codeRule('a');
    expect(issuesOf({ ...base, check: { type: 'x' } })).toEqual([
      'check: a rule needs exactly one of "check" or "evaluate"',
    ]);
    expect(issuesOf({ ...base, evaluate: 'code' })).toEqual(['evaluate: must be a function']);
    const { evaluate: _evaluate, ...meta } = base;
    expect(issuesOf({ ...meta, check: [] })).toEqual(['check: must be an object']);
    expect(issuesOf({ ...meta, check: { type: 'Bad' } })[0]).toMatch(/^type: must match/);
  });

  it('keeps declarative parameters to bounded, plain JSON without prototype keys', () => {
    const meta = { ...declarativeRule('a', { type: 'x' }) };
    const polluted = JSON.parse('{"type":"x","nested":{"__proto__":{"admin":true}}}') as unknown;
    expect(issuesOf({ ...meta, check: polluted })).toEqual([
      'check.nested.__proto__: is a forbidden key',
    ]);
    expect(issuesOf({ ...meta, check: { type: 'x', n: Number.NaN } })).toEqual([
      'check.n: must be a finite number',
    ]);
    expect(issuesOf({ ...meta, check: { type: 'x', d: new Date() } })).toEqual([
      'check.d: must be JSON data',
    ]);
    expect(issuesOf({ ...meta, check: { type: 'x', f: () => 1 } })).toEqual([
      'check.f: must be JSON data',
    ]);
    let deep: unknown = 1;
    for (let i = 0; i < 40; i++) deep = [deep];
    expect(issuesOf({ ...meta, check: { type: 'x', deep } })[0]).toMatch(/nested deeper/);
    const wide = { type: 'x', list: Array.from({ length: 10_001 }, () => 0) };
    expect(issuesOf({ ...meta, check: wide })[0]).toMatch(/more than 10000 values/);
    const nullProto = Object.assign(Object.create(null) as object, { type: 'x' });
    expect(issuesOf({ ...meta, check: nullProto })).toEqual([]);
  });

  it('rejects a top-level __proto__ key and drops nested ones from metadata', () => {
    const input = JSON.parse(
      '{"id":"a","version":"1.0.0","domain":"q","title":"t","severity":"low","status":"draft","check":{"type":"x"},"__proto__":{"x":1}}',
    ) as unknown;
    expect(issuesOf(input)).toEqual(['__proto__: is not a known rule property']);
    const nested = JSON.parse(
      '{"id":"a","version":"1.0.0","domain":"q","title":"t","severity":"low","status":"draft","check":{"type":"x"},"references":[{"source":"s","__proto__":{"polluted":true}}]}',
    ) as unknown;
    const rule = validateRule(nested);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.keys(rule.references?.[0] ?? {})).toEqual(['source']);
  });

  it('names the rule in the error message', () => {
    expect(() => validateRule({ id: 'x.y' })).toThrow(/Invalid rule "x.y"/);
    expect(() => validateRule({ id: 5 })).toThrow(/Invalid rule:/);
  });
});

describe('validateContext', () => {
  it('accepts a full context and returns an unshared copy', () => {
    const input = {
      jurisdictions: ['EU'],
      industry: 'retail',
      purpose: 'crm',
      asOf: '2026-12-21',
      facts: { org: { name: 'Acme' } },
      pins: { engine: '1.0.0', rules: { a: '1.0.0' }, rulesets: { gdpr: '0.1.0' } },
    };
    const ctx = validateContext(input);
    expect(ctx).toEqual(input);
    expect(ctx.jurisdictions).not.toBe(input.jurisdictions);
  });

  it('reports every problem', () => {
    const bad = JSON.parse(
      '{"jurisdictions":[1],"industry":"","asOf":"2026-13-01","facts":[],"pins":{"engine":"x","rules":[],"rulesets":{"a":"1","__proto__":"1.0.0"}},"other":1}',
    ) as unknown;
    let issues: string[] = [];
    try {
      validateContext(bad);
    } catch (e) {
      issues = (e as ContextValidationError).issues.map((i) => i.path);
    }
    expect(issues.sort()).toEqual(
      [
        'other',
        'jurisdictions[0]',
        'industry',
        'asOf',
        'facts',
        'pins.engine',
        'pins.rules',
        'pins.rulesets.a',
        'pins.rulesets.__proto__',
      ].sort(),
    );
    expect(() => validateContext('x')).toThrow(ContextValidationError);
    expect(() => validateContext({ pins: 1 })).toThrow(/pins: must be an object/);
  });

  it('rejects prototype keys and non-JSON values in facts', () => {
    const polluted = JSON.parse('{"facts":{"a":{"__proto__":{"admin":true}}}}') as unknown;
    expect(() => validateContext(polluted)).toThrow(/facts\.a\.__proto__: is a forbidden key/);
    expect(() => validateContext({ facts: { when: new Date() } })).toThrow(/must be JSON data/);
  });
});

describe('isIsoDate', () => {
  it('accepts only real calendar dates', () => {
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2023-02-29')).toBe(false);
    expect(isIsoDate('2024-1-01')).toBe(false);
    expect(isIsoDate(20240101)).toBe(false);
  });
});
