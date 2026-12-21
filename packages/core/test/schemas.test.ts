import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { Engine, RuleRegistry, type Finding } from '../src/index.js';
import { clock, codeRule, declarativeRule } from './helpers.js';

const root = new URL('..', import.meta.url);
const schema = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(`schemas/${file}`, root), 'utf8')) as Record<string, unknown>;

const ajv = new Ajv.default({ allErrors: true, strict: false });
const validateReport = ajv.compile(schema('evaluation-report.schema.json'));
const validateFinding = ajv.compile(schema('finding.schema.json'));
const validateRuleSchema = ajv.compile(schema('declarative-rule.schema.json'));
const validateContextSchema = ajv.compile(schema('evaluation-context.schema.json'));

describe('JSON Schemas', () => {
  it('are up to date with src/types.ts', () => {
    const script = fileURLToPath(new URL('scripts/generate-schemas.mjs', root));
    expect(() =>
      execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  }, 60_000);

  it('accept real reports covering every outcome and optional field', async () => {
    const registry = new RuleRegistry();
    registry.registerAll([
      codeRule(
        'a',
        () => ({
          outcome: 'fail',
          evidence: [{ dataset: 'd', record: 0, path: 'email', maskedValue: 'a***', note: 'n' }],
        }),
        { references: [{ source: 'GDPR', citation: 'Art. 5' }], remediation: 'r' },
      ),
      codeRule('b', { outcome: 'unknown', missingFacts: ['x'] }),
      codeRule('c', undefined, { status: 'draft' }),
      codeRule('d', undefined, { applicability: { jurisdictions: ['DZ'] } }),
      codeRule('e'),
      codeRule('f', () => ({ outcome: 'pass', evidence: [{}, {}] })),
    ]);
    const engine = new Engine({ registry, clock, maxEvidencePerFinding: 1 });
    const report = await engine.evaluate(
      {},
      {
        jurisdictions: ['EU'],
        industry: 'x',
        purpose: 'y',
        facts: { a: 1 },
        pins: { rulesets: { p: '1.0.0' } },
      },
    );
    expect(validateReport(report), JSON.stringify(validateReport.errors)).toBe(true);
    for (const finding of report.findings) {
      expect(validateFinding(finding), JSON.stringify(validateFinding.errors)).toBe(true);
    }
  });

  it('reject findings that break the contract', () => {
    const bad = { ruleId: 'a', outcome: 'passed' } as unknown as Finding;
    expect(validateFinding(bad)).toBe(false);
    const withRaw = {
      ruleId: 'a',
      ruleVersion: '1.0.0',
      domain: 'q',
      title: 't',
      severity: 'low',
      lifecycle: 'draft',
      outcome: 'pass',
      message: 'm',
      evidence: [{ id: 'a#1', value: 'raw secret' }],
      references: [],
    };
    expect(validateFinding(withRaw)).toBe(false);
  });

  it('validate declarative rules and contexts as data', () => {
    expect(validateRuleSchema(declarativeRule('a.b', { type: 'required', fields: ['x'] }))).toBe(
      true,
    );
    expect(
      validateRuleSchema({ ...declarativeRule('a.b', { type: 'x' }), severity: 'urgent' }),
    ).toBe(false);
    expect(validateRuleSchema({ ...declarativeRule('A B', { type: 'x' }) })).toBe(false);
    expect(validateContextSchema({ jurisdictions: ['EU'], facts: { a: { b: [1, 'x'] } } })).toBe(
      true,
    );
    expect(validateContextSchema({ jurisdictions: 'EU' })).toBe(false);
  });
});
