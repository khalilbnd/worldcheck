import { describe, expect, it } from 'vitest';
import {
  DependencyCycleError,
  DuplicateRuleError,
  RuleRegistry,
  RuleValidationError,
} from '../src/index.js';
import { assessApplicability } from '../src/extend.js';
import { codeRule } from './helpers.js';

describe('RuleRegistry', () => {
  it('registers, looks up versions and unregisters', () => {
    const reg = new RuleRegistry();
    reg.register(codeRule('a', undefined, { version: '1.10.0' }));
    reg.register(codeRule('a', undefined, { version: '1.2.0' }));
    reg.register(codeRule('a', undefined, { version: '2.0.0-beta.1' }));
    reg.register(codeRule('b'));
    expect(reg.size).toBe(4);
    expect(reg.versions('a')).toEqual(['1.2.0', '1.10.0', '2.0.0-beta.1']);
    expect(reg.get('a')?.version).toBe('2.0.0-beta.1');
    expect(reg.get('a', '1.2.0')?.version).toBe('1.2.0');
    expect(reg.get('a', '9.9.9')).toBeUndefined();
    expect(reg.get('zzz')).toBeUndefined();
    expect(reg.has('b')).toBe(true);
    expect(reg.list().map((r) => r.id)).toEqual(['a', 'b']);
    expect(reg.unregister('a', '9.9.9')).toBe(false);
    expect(reg.unregister('a', '2.0.0-beta.1')).toBe(true);
    expect(reg.get('a')?.version).toBe('1.10.0');
    expect(reg.unregister('b', '1.0.0')).toBe(true);
    expect(reg.has('b')).toBe(false);
    expect(reg.unregister('a')).toBe(true);
    expect(reg.unregister('a')).toBe(false);
    expect(reg.size).toBe(0);
    expect(reg.versions('a')).toEqual([]);
  });

  it('rejects duplicates and invalid rules', () => {
    const reg = new RuleRegistry();
    reg.register(codeRule('a'));
    expect(() => reg.register(codeRule('a'))).toThrow(DuplicateRuleError);
    expect(() => reg.register(codeRule('Bad Id'))).toThrow(RuleValidationError);
  });

  it('stores a frozen copy, unaffected by later changes to the input', () => {
    const reg = new RuleRegistry();
    const rule = codeRule('a', undefined, { tags: ['x'] });
    reg.register(rule);
    rule.tags?.push('y');
    rule.title = 'changed';
    const stored = reg.get('a');
    expect(stored?.tags).toEqual(['x']);
    expect(stored?.title).toBe('Rule a');
    expect(Object.isFrozen(stored)).toBe(true);
  });

  it('rejects dependency cycles at registration', () => {
    const reg = new RuleRegistry();
    reg.register(codeRule('a', undefined, { dependsOn: ['b'] }));
    reg.register(codeRule('b', undefined, { dependsOn: ['c'] }));
    let error: unknown;
    try {
      reg.register(codeRule('c', undefined, { dependsOn: ['a'] }));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(DependencyCycleError);
    expect((error as DependencyCycleError).cycle).toEqual(['c', 'a', 'b', 'c']);
    expect(reg.has('c')).toBe(false);
    // A cycle through another version of the same rule is also rejected.
    reg.register(codeRule('c', undefined, { version: '1.0.0' }));
    expect(() =>
      reg.register(codeRule('c', undefined, { version: '2.0.0', dependsOn: ['a'] })),
    ).toThrow(DependencyCycleError);
    // Diamonds are fine.
    reg.register(codeRule('d', undefined, { dependsOn: ['a', 'b'] }));
    reg.register(codeRule('e', undefined, { dependsOn: ['d', 'a', 'b'] }));
    expect(reg.size).toBe(5);
  });

  it('selects by domain, id, tag and pins', () => {
    const reg = new RuleRegistry();
    reg.register(codeRule('a', undefined, { domain: 'privacy', tags: ['pii'] }));
    reg.register(codeRule('b', undefined, { version: '1.0.0' }));
    reg.register(codeRule('b', undefined, { version: '2.0.0' }));
    expect(reg.select({ domains: ['privacy'] }).map((r) => r.id)).toEqual(['a']);
    expect(reg.select({ tags: ['pii'] }).map((r) => r.id)).toEqual(['a']);
    expect(reg.select({ ruleIds: ['b'] }).map((r) => r.version)).toEqual(['2.0.0']);
    expect(
      reg.select({ pins: { b: '1.0.0', unknownRule: '1.0.0' } }).map((r) => r.version),
    ).toEqual(['1.0.0', '1.0.0']);
    expect(() => reg.select({ pins: { b: '3.0.0' } })).toThrow(/pinned to 3.0.0/);
  });

  it('filters by applicability', () => {
    const reg = new RuleRegistry();
    reg.register(codeRule('eu', undefined, { applicability: { jurisdictions: ['EU'] } }));
    reg.register(codeRule('any'));
    expect(reg.applicable({ jurisdictions: ['EU'] }, '2026-01-01').map((r) => r.id)).toEqual([
      'any',
      'eu',
    ]);
    expect(reg.applicable({ jurisdictions: ['DZ'] }, '2026-01-01').map((r) => r.id)).toEqual([
      'any',
    ]);
    expect(reg.applicable({}, '2026-01-01').map((r) => r.id)).toEqual(['any']);
  });
});

describe('assessApplicability', () => {
  const rule = codeRule('r', undefined, {
    applicability: { jurisdictions: ['EU', 'DZ'], industries: ['health'], purposes: [] },
    effectiveFrom: '2024-01-01',
    effectiveUntil: '2027-12-31',
  });

  it('applies when every restriction matches', () => {
    expect(
      assessApplicability(rule, { jurisdictions: ['DZ'], industry: 'health' }, '2026-01-01'),
    ).toEqual({ status: 'applicable' });
  });

  it('is unknown when a restriction cannot be answered', () => {
    expect(assessApplicability(rule, { jurisdictions: [] }, '2026-01-01')).toMatchObject({
      status: 'unknown',
      missing: ['jurisdictions', 'industry'],
    });
  });

  it('is not applicable on a definite mismatch, even with missing context', () => {
    expect(assessApplicability(rule, { jurisdictions: ['US'] }, '2026-01-01')).toMatchObject({
      status: 'not_applicable',
      code: 'out_of_scope',
    });
    expect(
      assessApplicability(
        codeRule('p', undefined, { applicability: { purposes: ['hr'] } }),
        { purpose: 'marketing' },
        '2026-01-01',
      ),
    ).toMatchObject({ status: 'not_applicable' });
  });

  it('respects inclusive effective dates', () => {
    const ctx = { jurisdictions: ['EU'], industry: 'health' };
    expect(assessApplicability(rule, ctx, '2024-01-01').status).toBe('applicable');
    expect(assessApplicability(rule, ctx, '2027-12-31').status).toBe('applicable');
    expect(assessApplicability(rule, ctx, '2023-12-31')).toMatchObject({
      code: 'not_yet_effective',
    });
    expect(assessApplicability(rule, ctx, '2028-01-01')).toMatchObject({
      code: 'no_longer_effective',
    });
  });
});
