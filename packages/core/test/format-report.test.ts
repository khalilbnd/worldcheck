import { describe, expect, it } from 'vitest';
import { Engine, RuleRegistry, formatReport } from '../src/index.js';
import { clock, codeRule } from './helpers.js';

async function sampleReport(): Promise<Awaited<ReturnType<Engine['evaluate']>>> {
  const registry = new RuleRegistry();
  registry.registerAll([
    codeRule(
      'q.fail',
      () => ({
        outcome: 'fail',
        message:
          'Several values are wrong in a way that needs a long explanation to make the wrapping happen here.',
        evidence: Array.from({ length: 7 }, (_, i) => ({
          dataset: 'customers',
          record: i,
          path: 'email',
          maskedValue: 'a***b',
          note: 'bad',
        })),
      }),
      {
        severity: 'high',
        remediation: 'Fix the emails.',
        references: [
          { source: 'GDPR', citation: 'Art. 5(1)(d)', url: 'https://eur-lex.europa.eu/' },
          { source: 'Policy' },
        ],
        status: 'reviewed',
      },
    ),
    codeRule('q.unknown', { outcome: 'unknown', missingFacts: ['org.dpo'] }),
    codeRule('q.error', () => {
      throw new Error('x');
    }),
    codeRule('q.pass'),
    codeRule('q.na', { outcome: 'not_applicable' }),
  ]);
  return new Engine({ registry, clock, maxEvidencePerFinding: 6 }).evaluate(
    {},
    {
      jurisdictions: ['EU'],
      industry: 'retail',
      purpose: 'crm',
      facts: { a: 1 },
      pins: { rulesets: { gdpr: '0.1.0' } },
    },
  );
}

describe('formatReport', () => {
  it('renders a readable, deterministic summary', async () => {
    const report = await sampleReport();
    const text = formatReport(report, { width: 80 });
    expect(text).toBe(formatReport(report, { width: 80 }));
    expect(text).toContain('WorldCheck report: FAIL');
    expect(text).toContain(
      'Context: jurisdictions EU · industry retail · purpose crm · 1 facts provided',
    );
    expect(text).toContain('Rule packs: gdpr@0.1.0');
    expect(text).toContain(
      '5 rules: 1 passed, 1 failed, 1 unknown, 1 not assessed, 1 not applicable',
    );
    expect(text).toContain('Failures by severity: high 1');
    expect(text).toContain('FAILED (1)\n  [high] q.fail  Rule q.fail');
    expect(text).toContain('· customers › record 0 › email — value a***b — bad');
    expect(text).toContain('… 2 more');
    expect(text).toContain('Fix: Fix the emails.');
    expect(text).toContain('Source: GDPR Art. 5(1)(d) (https://eur-lex.europa.eu/)');
    expect(text).toContain('Source: Policy\n');
    expect(text).toContain('Rule status: reviewed');
    expect(text).toContain('Missing: org.dpo');
    expect(text).toContain('PASSED (1)\n  q.pass  Rule q.pass');
    expect(text).toContain('NOT APPLICABLE (1)');
    expect(text).toContain('not legal advice');
    for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(110);
  });

  it('can hide passed rules and limit evidence', async () => {
    const text = formatReport(await sampleReport(), { listPassed: false, maxEvidence: 1 });
    expect(text).not.toContain('PASSED');
    expect(text).toContain('… 6 more');
  });

  it('handles a minimal report', async () => {
    const text = formatReport(await new Engine({ clock }).evaluate());
    expect(text).toContain('WorldCheck report: NOT ASSESSED');
    expect(text).toContain('Context: 0 facts provided');
  });
});

describe('draft warning', () => {
  it('warns when results come from draft rules', async () => {
    const registry = new RuleRegistry();
    registry.registerAll([
      codeRule('d.one', { outcome: 'pass' }, { status: 'draft' }),
      codeRule('d.two', { outcome: 'not_applicable' }, { status: 'draft' }),
    ]);
    const engine = new Engine({ registry, clock });
    const included = await engine.evaluate({}, {}, { includeDraft: true });
    expect(formatReport(included)).toContain(
      'Warning: 1 result comes from draft rules that have not been reviewed.',
    );
    registry.register(codeRule('d.three', { outcome: 'fail' }, { status: 'draft' }));
    const two = await engine.evaluate({}, {}, { includeDraft: true });
    expect(formatReport(two)).toContain('Warning: 2 results come from draft rules');
    const excluded = await engine.evaluate();
    expect(formatReport(excluded)).not.toContain('Warning:');
  });
});
