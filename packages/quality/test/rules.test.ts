import { createReadStream, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  canonicalJson,
  csvDataset,
  formatReport,
  jsonDataset,
  parseJson,
  type Dataset,
  type Finding,
  type Outcome,
} from '@worldcheck/core';
import { nameTokens } from '@worldcheck/core/extend';
import { QUALITY_RULE_IDS, qualityRules, registerQuality } from '../src/index.js';

const clock = (): Date => new Date('2026-12-21T09:00:00.000Z');

interface Case {
  rule: string;
  case: string;
  datasets: { name: string; records: unknown[] }[];
  outcome: Outcome;
  evidence?: number;
  notes?: string[];
  masked?: string[];
}

const cases = JSON.parse(
  readFileSync(new URL('./fixtures/rule-cases.json', import.meta.url), 'utf8'),
) as Case[];

async function run(ruleId: string, datasets: Dataset[]): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.registerAll(qualityRules().filter((r) => r.id === ruleId));
  const report = await new Engine({ registry, clock }).evaluate({ datasets });
  return report.findings[0] as Finding;
}

describe('quality rules', () => {
  it('ships between 15 and 20 rules, all with fixtures for pass and fail', () => {
    expect(QUALITY_RULE_IDS.length).toBeGreaterThanOrEqual(15);
    expect(QUALITY_RULE_IDS.length).toBeLessThanOrEqual(20);
    for (const id of QUALITY_RULE_IDS) {
      const outcomes = cases.filter((c) => c.rule === id).map((c) => c.outcome);
      if (id === 'quality.input.parse-issues') continue; // covered with real CSV input below
      expect([id, outcomes.includes('pass'), outcomes.includes('fail')]).toEqual([id, true, true]);
    }
  });

  it('have complete metadata', () => {
    for (const rule of qualityRules()) {
      expect(rule.title.length).toBeGreaterThan(0);
      expect(rule.description?.length).toBeGreaterThan(0);
      expect(rule.remediation?.length).toBeGreaterThan(0);
      expect(rule.domain).toBe('quality');
      expect(rule.id.startsWith('quality.')).toBe(true);
    }
  });

  it.each(cases.map((c) => [`${c.rule}: ${c.case}`, c] as const))('%s', async (_name, c) => {
    const datasets = c.datasets.map((d) => jsonDataset(d.name, d.records));
    const finding = await run(c.rule, datasets);
    expect(finding.outcome, finding.message).toBe(c.outcome);
    if (c.evidence !== undefined) expect(finding.evidence).toHaveLength(c.evidence);
    if (c.notes !== undefined) expect(finding.evidence.map((e) => e.note)).toEqual(c.notes);
    if (c.masked !== undefined)
      expect(finding.evidence.map((e) => e.maskedValue)).toEqual(c.masked);
  });

  it('report CSV input problems', async () => {
    const clean = await run('quality.input.parse-issues', [await csvDataset('d', 'a,b\n1,2\n')]);
    expect(clean.outcome).toBe('pass');
    const broken = await run('quality.input.parse-issues', [
      await csvDataset('d', 'a,b\n1\n"x"y,2\n'),
    ]);
    expect(broken.outcome).toBe('fail');
    expect(broken.evidence.map((e) => [e.record, e.note])).toEqual([
      [undefined, 'text_after_quote: Text after a closing quote (line 3)'],
      [0, 'ragged_row: Row has 1 fields; the header has 2 (line 2)'],
    ]);
  });

  it('respect the missing-value threshold option', async () => {
    const ds = [jsonDataset('d', [{ a: 1 }, { a: null }])];
    const registry = new RuleRegistry();
    registry.registerAll(
      qualityRules({ missingValueThreshold: 0.5 }).filter(
        (r) => r.id === 'quality.fields.missing-values',
      ),
    );
    const report = await new Engine({ registry, clock }).evaluate({ datasets: ds });
    expect(report.findings[0]?.outcome).toBe('pass');
    expect(() => qualityRules({ missingValueThreshold: 2 })).toThrow(RangeError);
    expect(() => qualityRules({ missingValueThreshold: Number.NaN })).toThrow(RangeError);
  });

  it('split field names into words', () => {
    expect(nameTokens('createdAt')).toEqual(['created', 'at']);
    expect(nameTokens('billing_country-code')).toEqual(['billing', 'country', 'code']);
    expect(nameTokens('E-Mail')).toEqual(['e', 'mail']);
  });
});

describe('the example customer file', () => {
  const file = new URL('../../../examples/customers/customers.csv', import.meta.url);
  const rulesFile = new URL('../../../examples/customers/rules.json', import.meta.url);

  async function evaluate(): Promise<Awaited<ReturnType<Engine['evaluate']>>> {
    const customers = await csvDataset('customers', createReadStream(file));
    const engine = registerQuality(new Engine({ clock }));
    engine.registry.registerAll(parseJson(readFileSync(rulesFile, 'utf8')) as never);
    return engine.evaluate({ datasets: [customers] });
  }

  it('produces the expected findings (snapshot)', async () => {
    const report = await evaluate();
    const summary = report.findings.map(
      (f) => `${f.outcome.padEnd(14)} ${f.ruleId} (${f.evidence.length})`,
    );
    expect(summary).toMatchSnapshot();
    // The engine version changes with every release; keep it out of the snapshot.
    expect(
      formatReport({ ...report, engine: { ...report.engine, version: '<version>' } }),
    ).toMatchSnapshot();
  });

  it('never puts raw personal values in the report', async () => {
    const report = await evaluate();
    const text = canonicalJson(report) + formatReport(report);
    for (const raw of [
      'sara.haddad(at)example.com',
      'Haddad',
      '2031-01-01',
      '03/05/1990',
      '1,200.00',
      'www.weber.example',
      'Ait Ali',
      '+213 555 12 34 56',
      'amina.benali',
    ]) {
      expect(text).not.toContain(raw);
    }
  });

  it('is reproducible', async () => {
    expect(canonicalJson(await evaluate())).toBe(canonicalJson(await evaluate()));
  });
});

describe('registerQuality', () => {
  it('registers rules and the json-schema check once', () => {
    const engine = new Engine();
    registerQuality(engine);
    expect(engine.checkTypes()).toContain('json-schema');
    expect(engine.registry.size).toBe(QUALITY_RULE_IDS.length);
    const other = new Engine();
    registerQuality(other, { missingValueThreshold: 0.1 });
    expect(() => {
      const again = new Engine();
      registerQuality(again);
      again.registry.unregister(QUALITY_RULE_IDS[0] as string);
      registerQuality(again);
    }).toThrow(/already registered/);
  });
});
