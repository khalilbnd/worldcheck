/**
 * Property-based tests: the report depends only on the rules, input,
 * context and clock, not on registration order or completion timing.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  canonicalJson,
  formatReport,
  type CodeRule,
  type Outcome,
} from '../src/index.js';
import { clock, codeRule, declarativeRule } from './helpers.js';

const outcomes: Outcome[] = ['pass', 'fail', 'unknown', 'not_assessed', 'not_applicable'];

interface RuleSpec {
  outcome: Outcome;
  delayMs: number;
  dependsOnPrevious: boolean;
  needsFact: boolean;
  domain: 'quality' | 'privacy' | 'integrity';
  evidence: number;
}

const specArb = fc.record<RuleSpec>({
  outcome: fc.constantFrom(...outcomes),
  delayMs: fc.integer({ min: 0, max: 3 }),
  dependsOnPrevious: fc.boolean(),
  needsFact: fc.boolean(),
  domain: fc.constantFrom('quality', 'privacy', 'integrity'),
  evidence: fc.integer({ min: 0, max: 3 }),
});

function buildRules(specs: RuleSpec[]): CodeRule[] {
  return specs.map((s, i) =>
    codeRule(
      `rule.n${i}`,
      async () => {
        await new Promise((r) => setTimeout(r, s.delayMs));
        return {
          outcome: s.outcome,
          // Evidence returned in reverse order to prove the engine sorts it.
          evidence: Array.from({ length: s.evidence }, (_, k) => ({
            dataset: 'd',
            record: s.evidence - k,
            path: 'f',
          })),
        };
      },
      {
        domain: s.domain,
        ...(s.dependsOnPrevious && i > 0 ? { dependsOn: [`rule.n${i - 1}`] } : {}),
        ...(s.needsFact ? { requires: { facts: ['org.flag'] } } : {}),
      },
    ),
  );
}

async function run(rules: CodeRule[], concurrency: number, withFact: boolean): Promise<string> {
  const registry = new RuleRegistry();
  registry.registerAll(rules);
  const engine = new Engine({ registry, clock, concurrency });
  const report = await engine.evaluate({}, withFact ? { facts: { org: { flag: true } } } : {});
  return canonicalJson(report);
}

describe('determinism', () => {
  it('gives the same report regardless of registration order and concurrency', async () => {
    await fc.assert(
      fc.property(
        fc.array(specArb, { minLength: 1, maxLength: 8 }),
        fc.boolean(),
        fc.integer({ min: 1, max: 4 }),
        async (specs, withFact, concurrency) => {
          const rules = buildRules(specs);
          const forward = await run(rules, concurrency, withFact);
          const reversed = await run([...rules].reverse(), 1, withFact);
          expect(reversed).toBe(forward);
        },
      ),
      { numRuns: 40 },
    );
  });

  it('never reports pass for a rule whose required fact is missing', async () => {
    await fc.assert(
      fc.property(fc.array(specArb, { minLength: 1, maxLength: 6 }), async (specs) => {
        const report = JSON.parse(await run(buildRules(specs), 4, false)) as {
          findings: { ruleId: string; outcome: Outcome }[];
        };
        specs.forEach((s, i) => {
          if (!s.needsFact) return;
          const f = report.findings.find((x) => x.ruleId === `rule.n${i}`);
          expect(f?.outcome).not.toBe('pass');
        });
      }),
      { numRuns: 40 },
    );
  });
});

describe('no raw values in reports', () => {
  // Values long enough that finding one verbatim in a report means it leaked;
  // masking keeps at most the first and last character and a domain suffix.
  const secret = fc.stringMatching(/^[a-z0-9]{10,30}$/);
  const record = fc.record({ secret, code: secret, amount: secret });

  it('never puts input values in JSON or text reports from built-in checks', async () => {
    await fc.assert(
      fc.property(fc.array(record, { minLength: 1, maxLength: 30 }), async (records) => {
        const registry = new RuleRegistry();
        registry.registerAll([
          declarativeRule('p.format', { type: 'format', field: 'secret', format: 'email' }),
          declarativeRule('p.pattern', { type: 'format', field: 'code', pattern: '^[A-Z]{3}$' }),
          declarativeRule('p.enum', { type: 'enum', field: 'code', values: ['a', 'b'] }),
          declarativeRule('p.unique', { type: 'unique', field: 'secret' }),
          declarativeRule('p.type', { type: 'type', field: 'amount', types: ['number'] }),
          declarativeRule('p.range', { type: 'range', field: 'secret', maxLength: 5 }),
          declarativeRule('p.expr', { type: 'expression', expression: 'secret == code' }),
        ]);
        const engine = new Engine({ registry, clock });
        // Duplicate the first record so the unique check reports a repeat.
        const data = [...records, records[0]!];
        const report = await engine.evaluate({ datasets: [{ name: 'd', records: data }] });
        expect(report.findings.some((f) => f.outcome === 'fail')).toBe(true);
        const outputs = [canonicalJson(report), formatReport(report)];
        for (const r of data) {
          for (const value of [r.secret, r.code, r.amount]) {
            for (const out of outputs) expect(out).not.toContain(value);
          }
        }
      }),
      { numRuns: 60 },
    );
  });
});
