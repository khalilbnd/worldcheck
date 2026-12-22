import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  type DeclarativeCheck,
  type EvaluationContext,
  type Finding,
} from '../src/index.js';
import { BUILTIN_CHECKS, evaluateFactCondition, factConditionProblems } from '../src/extend.js';
import { clock, declarativeRule } from './helpers.js';

async function run(check: DeclarativeCheck, context: EvaluationContext = {}): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.register(declarativeRule('t.fact', check));
  const report = await new Engine({ registry, clock }).evaluate({}, context);
  return report.findings[0] as Finding;
}

const facts = {
  privacy: { retentionDays: 365, lawfulBasis: 'contract', notes: '  ', fields: ['email'] },
  transfers: { outsideCountry: true, safeguard: 'scc' },
  security: { encryptionAtRest: false },
};

describe('fact check', () => {
  it('is a built-in check type', () => {
    expect(Object.keys(BUILTIN_CHECKS)).toContain('fact');
  });

  it('passes, fails or is unknown on each kind of test', async () => {
    const cases: [DeclarativeCheck, string, string][] = [
      [
        { type: 'fact', fact: 'privacy.retentionDays' },
        'pass',
        'Met: privacy.retentionDays is supplied.',
      ],
      [
        { type: 'fact', fact: 'privacy.retentionDays', min: 1 },
        'pass',
        'Met: privacy.retentionDays is at least 1.',
      ],
      [
        { type: 'fact', fact: 'privacy.retentionDays', max: 90 },
        'fail',
        'Not met: privacy.retentionDays is at most 90.',
      ],
      [
        { type: 'fact', fact: 'privacy.retentionDays', min: 1, max: 400 },
        'pass',
        'Met: privacy.retentionDays is between 1 and 400.',
      ],
      [
        { type: 'fact', fact: 'privacy.lawfulBasis', min: 1 },
        'fail',
        'Not met: privacy.lawfulBasis is at least 1.',
      ],
      [
        { type: 'fact', fact: 'security.encryptionAtRest', equals: true },
        'fail',
        'Not met: security.encryptionAtRest is true.',
      ],
      [
        { type: 'fact', fact: 'transfers.safeguard', in: ['adequacy', 'scc'] },
        'pass',
        'Met: transfers.safeguard is one of "adequacy", "scc".',
      ],
      [
        { type: 'fact', fact: 'privacy.lawfulBasis', nonEmpty: true },
        'pass',
        'Met: privacy.lawfulBasis is recorded.',
      ],
      [
        { type: 'fact', fact: 'privacy.notes', nonEmpty: true },
        'fail',
        'Not met: privacy.notes is recorded.',
      ],
      [
        { type: 'fact', fact: 'privacy.fields', nonEmpty: true },
        'pass',
        'Met: privacy.fields is recorded.',
      ],
      [
        { type: 'fact', fact: 'privacy.dpo', equals: true },
        'unknown',
        'Required fact was not supplied: privacy.dpo',
      ],
    ];
    for (const [check, outcome, message] of cases) {
      const f = await run(check, { facts });
      expect([f.outcome, f.message], JSON.stringify(check)).toEqual([outcome, message]);
    }
    const missing = await run({ type: 'fact', fact: 'privacy.dpo' }, { facts });
    expect(missing.missingFacts).toEqual(['privacy.dpo']);
  });

  it('applies only when the "when" condition holds', async () => {
    const check: DeclarativeCheck = {
      type: 'fact',
      fact: 'transfers.authorization',
      nonEmpty: true,
      when: { fact: 'transfers.outsideCountry', equals: true },
    };
    expect((await run(check, { facts })).outcome).toBe('unknown');
    const none = await run(check, { facts: { transfers: { outsideCountry: false } } });
    expect([none.outcome, none.message]).toEqual([
      'not_applicable',
      'Applies only when transfers.outsideCountry is true.',
    ]);
    const unknownWhen = await run(check, { facts: {} });
    expect(unknownWhen).toMatchObject({
      outcome: 'unknown',
      missingFacts: ['transfers.outsideCountry'],
    });
    const ok = await run(check, {
      facts: { transfers: { outsideCountry: true, authorization: 'ANPDP-1' } },
    });
    expect(ok.outcome).toBe('pass');
  });

  it('never echoes the fact value', async () => {
    const f = await run(
      { type: 'fact', fact: 'org.secret', equals: 'expected' },
      { facts: { org: { secret: 'hunter2' } } },
    );
    expect(JSON.stringify(f)).not.toContain('hunter2');
  });

  it('rejects invalid conditions', async () => {
    const cases: [DeclarativeCheck, string][] = [
      [{ type: 'fact' }, '"fact" must be a fact key'],
      [{ type: 'fact', fact: 'bad key!' }, '"fact" must be a fact key'],
      [{ type: 'fact', fact: 'a', in: [] }, '"in" must be a non-empty list'],
      [{ type: 'fact', fact: 'a', min: 'x' }, '"min" must be a number'],
      [{ type: 'fact', fact: 'a', nonEmpty: false }, '"nonEmpty" must be true'],
      [{ type: 'fact', fact: 'a', equals: 1, min: 0 }, 'give one of'],
      [{ type: 'fact', fact: 'a', when: 5 }, '"when" must be an object'],
      [
        { type: 'fact', fact: 'a', when: { fact: 'b', other: 1 } },
        'when: unknown parameter "other"',
      ],
      [{ type: 'fact', fact: 'a', extra: 1 }, 'unknown parameter "extra"'],
    ];
    for (const [check, problem] of cases) {
      const f = await run(check);
      expect([f.outcome, f.message]).toEqual(['not_assessed', expect.stringContaining(problem)]);
    }
  });

  it('exposes the condition helpers', () => {
    expect(factConditionProblems({ fact: 'a.b', equals: 1 }, 'c')).toEqual([]);
    expect(factConditionProblems([], 'c')).toEqual(['"c" must be an object with a "fact"']);
    expect(evaluateFactCondition({ fact: 'a' }, { fact: () => undefined })).toEqual({
      status: 'missing',
      fact: 'a',
      description: 'a is supplied',
    });
  });
});
