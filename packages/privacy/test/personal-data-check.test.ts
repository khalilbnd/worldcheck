import {
  Engine,
  RuleRegistry,
  type Dataset,
  type DeclarativeCheck,
  type EvaluationContext,
  type Finding,
} from '@worldcheck/core';
import { describe, expect, it } from 'vitest';
import { registerPrivacy } from '../src/index.js';

const patients: Dataset = {
  name: 'patients',
  records: [{ email: 'a@example.com', diagnosis: 'x', passport_no: 'X1' }],
};
const stock: Dataset = { name: 'stock', records: [{ sku: 'A1' }] };

async function run(
  check: DeclarativeCheck,
  datasets: Dataset[] = [patients, stock],
  context: EvaluationContext = {},
): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.register({
    id: 't.pd',
    version: '1.0.0',
    domain: 'privacy',
    title: 'test',
    severity: 'high',
    status: 'approved',
    check,
  });
  const engine = registerPrivacy(new Engine({ registry }));
  const report = await engine.evaluate({ datasets }, context);
  return report.findings.find((f) => f.ruleId === 't.pd') as Finding;
}

const then = { fact: 'privacy.specialCategoryBasis', nonEmpty: true };

describe('personal-data check', () => {
  it('applies the condition when matching data is detected', async () => {
    const check: DeclarativeCheck = { type: 'personal-data', categories: ['special.'], then };
    const missing = await run(check);
    expect(missing).toMatchObject({
      outcome: 'unknown',
      missingFacts: ['privacy.specialCategoryBasis'],
    });
    expect(missing.message).toBe(
      '1 matching field detected. Required fact was not supplied: privacy.specialCategoryBasis',
    );
    expect(missing.evidence).toEqual([
      expect.objectContaining({
        dataset: 'patients',
        path: 'diagnosis',
        category: 'pii.special.health',
      }),
    ]);
    const ok = await run(check, undefined, {
      facts: { privacy: { specialCategoryBasis: 'explicit-consent' } },
    });
    expect(ok.outcome).toBe('pass');
    const bad = await run(check, undefined, { facts: { privacy: { specialCategoryBasis: '' } } });
    expect(bad.outcome).toBe('fail');
  });

  it('is not applicable without matching data, by category, sensitivity or dataset', async () => {
    const none = await run({ type: 'personal-data', categories: ['special.'], then }, [stock]);
    expect([none.outcome, none.message]).toEqual([
      'not_applicable',
      'No matching personal data was detected (special.).',
    ]);
    const anyData = await run({ type: 'personal-data', then }, [stock]);
    expect(anyData.message).toBe('No matching personal data was detected.');
    const exact = await run({ type: 'personal-data', categories: ['national-id'], then });
    expect(exact.evidence.map((e) => e.path)).toEqual(['passport_no']);
    const sensitive = await run({ type: 'personal-data', sensitivity: 'sensitive', then });
    expect(sensitive.evidence.map((e) => e.path).sort()).toEqual(['diagnosis', 'passport_no']);
    const scoped = await run({ type: 'personal-data', dataset: 'stock', then });
    expect(scoped.outcome).toBe('not_applicable');
    const missingDs = await run({ type: 'personal-data', dataset: 'nope', then });
    expect(missingDs.outcome).toBe('unknown');
  });

  it('respects "when"', async () => {
    const check: DeclarativeCheck = {
      type: 'personal-data',
      when: { fact: 'processing.largeScale', equals: true },
      then: { fact: 'privacy.dpia.completed', equals: true },
    };
    const off = await run(check, undefined, { facts: { processing: { largeScale: false } } });
    expect(off.outcome).toBe('not_applicable');
    expect(off.evidence.length).toBeGreaterThan(0);
  });

  it('rejects invalid parameters', async () => {
    const cases: [DeclarativeCheck, string][] = [
      [{ type: 'personal-data' }, '"then" is required'],
      [{ type: 'personal-data', then, categories: [] }, '"categories" must be a non-empty list'],
      [{ type: 'personal-data', then, categories: [1] }, '"categories" must be a non-empty list'],
      [{ type: 'personal-data', then, sensitivity: 'secret' }, '"sensitivity" must be one of'],
      [{ type: 'personal-data', then: { fact: 'x', min: 'a' } }, 'then: "min" must be a number'],
      [{ type: 'personal-data', then, when: 3 }, '"when" must be an object'],
    ];
    for (const [check, problem] of cases) {
      const f = await run(check);
      expect([f.outcome, f.message]).toEqual(['not_assessed', expect.stringContaining(problem)]);
    }
  });
});
