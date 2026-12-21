/**
 * Phase 1 exit gate: two hand-written rules give a correct, reproducible
 * report, including "unknown" when context is missing.
 */
import { describe, expect, it } from 'vitest';
import { Engine, RuleRegistry, canonicalJson } from '../src/index.js';
import { customers, fixedClock, recordsPresent, retentionDefined } from './fixtures/gate-rules.js';

function engine(order: 'forward' | 'reverse' = 'forward', clock = fixedClock): Engine {
  const registry = new RuleRegistry();
  const rules =
    order === 'forward' ? [recordsPresent, retentionDefined] : [retentionDefined, recordsPresent];
  registry.registerAll(rules);
  return new Engine({ registry, clock });
}

describe('Phase 1 exit gate', () => {
  it('reports unknown, naming the missing fact, when context is missing', async () => {
    const report = await engine().evaluate({ datasets: [customers] }, { jurisdictions: ['EU'] });
    const retention = report.findings.find((f) => f.ruleId === retentionDefined.id);
    expect(retention).toMatchObject({
      outcome: 'unknown',
      reason: { code: 'missing_context' },
      missingFacts: ['organization.retentionPeriodDays'],
    });
    expect(report.findings.find((f) => f.ruleId === recordsPresent.id)?.outcome).toBe('pass');
    expect(report.status).toBe('review_required');
    expect(report.summary.outcomes).toEqual({
      pass: 1,
      fail: 0,
      unknown: 1,
      not_assessed: 0,
      not_applicable: 0,
    });
  });

  it('passes both rules when the fact is supplied', async () => {
    const report = await engine().evaluate(
      { datasets: [customers] },
      { facts: { organization: { retentionPeriodDays: 365 } } },
    );
    // Sorted by domain ("privacy" < "quality"), then rule id.
    expect(report.findings.map((f) => [f.domain, f.ruleId, f.outcome])).toEqual([
      ['privacy', 'demo.privacy.retention-period-defined', 'pass'],
      ['quality', 'demo.customers.records-present', 'pass'],
    ]);
    expect(report.status).toBe('pass');
    expect(report.statusExplanation).toMatch(/not a statement of legal compliance/);
    expect(report.disclaimer).toMatch(/not legal advice/);
    expect(report.context.factsProvided).toEqual(['organization.retentionPeriodDays']);
  });

  it('fails the retention rule on a bad fact and skips it when its prerequisite fails', async () => {
    const bad = await engine().evaluate(
      { datasets: [customers] },
      { facts: { organization: { retentionPeriodDays: -1 } } },
    );
    expect(bad.status).toBe('fail');
    const empty = await engine().evaluate(
      { datasets: [{ name: 'customers', records: [] }] },
      { facts: { organization: { retentionPeriodDays: 365 } } },
    );
    expect(empty.findings.find((f) => f.ruleId === retentionDefined.id)).toMatchObject({
      outcome: 'not_assessed',
      reason: { code: 'dependency_not_passed' },
    });
  });

  it('is reproducible: same input and versions give a byte-identical report', async () => {
    const input = { datasets: [customers] };
    const context = { jurisdictions: ['EU'], facts: { organization: { retentionPeriodDays: 30 } } };
    const a = canonicalJson(await engine('forward').evaluate(input, context));
    const b = canonicalJson(await engine('forward').evaluate(input, context));
    const c = canonicalJson(await engine('reverse').evaluate(input, context));
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(JSON.stringify(await engine('reverse').evaluate(input, context))).toBe(
      JSON.stringify(await engine('forward').evaluate(input, context)),
    );
  });

  it('differs only in the timestamp when the clock moves', async () => {
    const later = (): Date => new Date('2026-12-21T17:30:00.000Z');
    const a = await engine('forward').evaluate({ datasets: [customers] });
    const b = await engine('forward', later).evaluate({ datasets: [customers] });
    expect({ ...b, generatedAt: a.generatedAt }).toEqual(a);
    expect(b.generatedAt).not.toBe(a.generatedAt);
  });
});
