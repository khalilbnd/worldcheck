import { Engine, RuleRegistry, type CodeRule, type EvaluationReport } from '@worldcheck/core';
import { describe, expect, it } from 'vitest';
import {
  AUDIT_STATEMENT,
  createAuditRecord,
  formatReportHtml,
  reportHash,
  verifyAuditChain,
  verifyAuditRecord,
} from '../src/index.js';

const SCRIPT_URL = ['javascript', 'alert(1)'].join(':');
const clock = (): Date => new Date('2026-12-21T09:00:00Z');

function rule(id: string, extra: Partial<CodeRule>): CodeRule {
  return {
    id,
    version: '1.0.0',
    domain: 'privacy',
    title: `Rule ${id}`,
    severity: 'high',
    status: 'approved',
    evaluate: () => ({ outcome: 'pass' }),
    ...extra,
  };
}

async function sample(): Promise<EvaluationReport> {
  const registry = new RuleRegistry();
  registry.registerAll([
    rule('r.fail', {
      title: 'Emails <b>are</b> valid & "quoted"',
      evaluate: () => ({
        outcome: 'fail',
        message: 'Bad <script>alert(1)</script>',
        evidence: [
          {
            dataset: 'customers',
            record: 1,
            path: 'email',
            maskedValue: 'a***@***.com',
            note: 'not valid',
            category: 'pii.email',
            confidence: 0.9,
            related: [{ dataset: 'customers', record: 0 }],
          },
          { dataset: 'customers', record: 2, path: 'email' },
        ],
      }),
      remediation: 'Fix <it>',
      references: [
        {
          source: 'gdpr',
          citation: 'Art. 5',
          title: 'Principles',
          url: 'https://eur-lex.europa.eu/x',
        },
        { source: 'bad', citation: 'x', url: SCRIPT_URL },
        { source: 'none' },
      ],
    }),
    rule('r.unknown', {
      status: 'draft',
      requires: { facts: ['privacy.retentionDays'] },
    }),
    rule('r.pass', {}),
    rule('r.na', { evaluate: () => ({ outcome: 'not_applicable' }) }),
    rule('r.error', {
      evaluate: () => {
        throw new Error('boom');
      },
    }),
  ]);
  return new Engine({ registry, clock, maxEvidencePerFinding: 2 }).evaluate(
    {
      datasets: [
        { name: 'customers', records: [{ email: 'raw@example.com' }], source: { format: 'csv' } },
      ],
    },
    {
      jurisdictions: ['EU'],
      industry: 'retail',
      purpose: 'crm',
      pins: { rulesets: { gdpr: '0.1.0' } },
    },
    { includeDraft: true },
  );
}

describe('HTML report', () => {
  it('is self-contained, escaped and deterministic', async () => {
    const report = await sample();
    const html = formatReportHtml(report);
    expect(html).toBe(formatReportHtml(report));
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link|src=|@import|url\(/i);
    expect(html).toContain('Bad &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Emails &lt;b&gt;are&lt;/b&gt; valid &amp; &quot;quoted&quot;');
    expect(html).not.toContain(SCRIPT_URL);
    expect(html).not.toContain('alert(1)</a>');
    expect(html).toContain(
      '<a href="https://eur-lex.europa.eu/x" rel="noopener noreferrer">gdpr Art. 5</a>',
    );
    expect(html).not.toContain('raw@example.com');
    expect(html).toContain(report.disclaimer.replace(/"/g, '&quot;'));
  });

  it('shows status, counts, scope, inputs, evidence and draft warnings', async () => {
    const report = await sample();
    const html = formatReportHtml(report, { title: 'Customers <check>', maxEvidence: 1 });
    expect(html).toContain('<title>Customers &lt;check&gt;</title>');
    expect(html).toContain('class="status s-fail">Fail</div>');
    expect(html).toContain(
      'Jurisdictions: EU · Industry: retail · Purpose: crm · 0 facts provided',
    );
    expect(html).toContain('Rule packs: gdpr 0.1.0');
    expect(html).toContain(report.inputs[0]?.fingerprint as string);
    expect(html).toContain('a***@***.com');
    expect(html).toContain('pii.email, confidence 0.90');
    expect(html).toContain('(see customers › record 0)');
    expect(html).toContain('1 more not shown.');
    expect(html).toContain('Missing facts:</span> <code>privacy.retentionDays</code>');
    expect(html).toContain('Reason: rule_error');
    expect(html).toContain('How to fix</div><p>Fix &lt;it&gt;</p>');
    expect(html).toContain('1 result comes from draft rules');
    expect(html).toContain('draft rule</span>');
    for (const section of [
      'Failed (1)',
      'Unknown: could not be decided (1)',
      'Not assessed (1)',
      'Passed (1)',
      'Not applicable (1)',
    ]) {
      expect(html).toContain(section);
    }
  });

  it('handles minimal reports', async () => {
    const report = await new Engine({ clock }).evaluate();
    const html = formatReportHtml(report);
    expect(html).toContain('Not assessed');
    expect(html).not.toContain('Rule packs:');
    expect(html).not.toContain('<th>Dataset</th>');
    const old = { ...report } as Partial<EvaluationReport>;
    delete old.inputs;
    expect(formatReportHtml(old as EvaluationReport)).toContain('0 facts provided');
    const pass = await new Engine({
      clock,
      registry: Object.assign(new RuleRegistry(), {}),
    }).evaluate();
    expect(formatReportHtml(pass)).toContain('s-not_assessed');
  });
});

describe('audit records', () => {
  it('records hashes, versions and inputs, and verifies', async () => {
    const report = await sample();
    const record = createAuditRecord(report, { packDigests: { gdpr: 'sha256:abc' } });
    expect(record).toMatchObject({
      auditVersion: '1.0',
      createdAt: '2026-12-21T09:00:00.000Z',
      reportHash: reportHash(report),
      engine: report.engine,
      status: 'fail',
      rulesets: { gdpr: { version: '0.1.0', digest: 'sha256:abc' } },
      statement: AUDIT_STATEMENT,
    });
    expect(record.rules['r.fail']).toBe('1.0.0');
    expect(record.inputs).toEqual([
      { dataset: 'customers', records: 1, fingerprint: report.inputs[0]?.fingerprint },
    ]);
    expect(record.recordHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(verifyAuditRecord(record, report)).toEqual({ ok: true, problems: [] });
    expect(createAuditRecord(report).rulesets).toEqual({ gdpr: { version: '0.1.0' } });
    expect(AUDIT_STATEMENT).toContain('does not prove that the input data is true');
  });

  it('detects a changed report, a changed record and changed inputs', async () => {
    const report = await sample();
    const record = createAuditRecord(report);
    const edited = structuredClone(report);
    (edited.findings[0] as { outcome: string }).outcome = 'pass';
    expect(verifyAuditRecord(record, edited).problems).toEqual([
      'the report does not match the record: it was changed, or it is a different report',
    ]);
    const forged = { ...record, status: 'pass' as const };
    expect(verifyAuditRecord(forged).problems).toEqual([
      'the record was changed after it was made',
    ]);
    const otherInput = structuredClone(report);
    (otherInput.inputs[0] as { fingerprint: string }).fingerprint = 'sha256:0';
    expect(verifyAuditRecord(record, otherInput).problems).toContain(
      'input customers differs from the record',
    );
    expect(verifyAuditRecord({ ...record, auditVersion: '2.0' as never }).problems[0]).toBe(
      'unsupported audit version "2.0"',
    );
    const noInputs = { ...report } as Partial<EvaluationReport>;
    delete noInputs.inputs;
    expect(createAuditRecord(noInputs as EvaluationReport).inputs).toEqual([]);
    expect(
      verifyAuditRecord(
        createAuditRecord(noInputs as EvaluationReport),
        noInputs as EvaluationReport,
      ).ok,
    ).toBe(true);
    const unfingerprinted = await new Engine({ clock, fingerprintInputs: false }).evaluate({
      datasets: [{ name: 'd', records: [] }],
    });
    expect(createAuditRecord(unfingerprinted).inputs).toEqual([{ dataset: 'd', records: 0 }]);
  });

  it('chains records and detects removed or reordered ones', async () => {
    const report = await sample();
    const first = createAuditRecord(report);
    const second = createAuditRecord(report, { previous: first });
    const third = createAuditRecord(report, { previous: second });
    expect(second.previousRecordHash).toBe(first.recordHash);
    expect(verifyAuditChain([first, second, third])).toEqual({ ok: true, problems: [] });
    expect(verifyAuditChain([first, third]).problems).toEqual([
      'record 2: does not link to record 1; a record was removed, added or reordered',
    ]);
    expect(verifyAuditChain([second, third]).problems).toEqual([
      'record 1: links to a previous record that is not in the log',
    ]);
    const tampered = { ...second, status: 'pass' as const };
    expect(verifyAuditChain([first, tampered, third]).problems).toContain(
      'record 2: the record was changed after it was made',
    );
  });
});
