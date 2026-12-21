// Phase 1 exit gate, run against the BUILT package (dist/), not the sources.
// Two hand-written rules; the first run lacks a required fact and must say
// "unknown", the second supplies it. Each run is repeated to prove the
// report is byte-identical.
import { Engine, RuleRegistry, canonicalJson } from '@worldcheck/core';

const rules = [
  {
    id: 'demo.customers.records-present',
    version: '1.0.0',
    domain: 'quality',
    title: 'Customer dataset is not empty',
    severity: 'high',
    status: 'approved',
    evaluate: (ctx) => {
      const customers = ctx.dataset('customers');
      if (customers === undefined) return { outcome: 'unknown', message: 'No customers dataset.' };
      return customers.records.length > 0
        ? { outcome: 'pass', message: `${customers.records.length} customer records found.` }
        : { outcome: 'fail', message: 'The customers dataset has no records.' };
    },
  },
  {
    id: 'demo.privacy.retention-period-defined',
    version: '1.0.0',
    domain: 'privacy',
    title: 'A retention period is defined for customer data',
    severity: 'medium',
    status: 'approved',
    requires: { facts: ['organization.retentionPeriodDays'] },
    dependsOn: ['demo.customers.records-present'],
    references: [{ source: 'Example policy', citation: 'Section 4.2' }],
    evaluate: (ctx) => {
      const days = ctx.requireFact('organization.retentionPeriodDays');
      return Number.isInteger(days) && days > 0
        ? { outcome: 'pass', message: `Retention period is ${days} days.` }
        : { outcome: 'fail', message: 'Retention period must be a positive whole number of days.' };
    },
  },
];

const input = {
  datasets: [
    {
      name: 'customers',
      records: [
        { id: 'c1', email: 'ana@example.com' },
        { id: 'c2', email: 'ben@example.org' },
      ],
    },
  ],
};

async function evaluate(context) {
  const registry = new RuleRegistry();
  registry.registerAll(rules);
  const engine = new Engine({ registry, clock: () => new Date('2026-12-21T09:00:00.000Z') });
  return engine.evaluate(input, context);
}

function print(title, report) {
  console.log(`\n== ${title}: overall ${report.status.toUpperCase()}`);
  console.log(`   ${report.statusExplanation}`);
  for (const f of report.findings) {
    const missing = f.missingFacts ? `  [missing: ${f.missingFacts.join(', ')}]` : '';
    console.log(`   ${f.outcome.padEnd(14)} ${f.ruleId}  ${f.message}${missing}`);
  }
}

let ok = true;
const check = (label, condition) => {
  console.log(`   ${condition ? 'OK  ' : 'FAIL'} ${label}`);
  ok &&= condition;
};

const withoutFact = await evaluate({ jurisdictions: ['EU'] });
print('Run 1, fact missing', withoutFact);
const retention = withoutFact.findings.find(
  (f) => f.ruleId === 'demo.privacy.retention-period-defined',
);
check('missing fact gives "unknown", not "pass"', retention?.outcome === 'unknown');
check(
  'the missing fact is named',
  retention?.missingFacts?.[0] === 'organization.retentionPeriodDays',
);
check('overall status is review_required', withoutFact.status === 'review_required');
check(
  'repeat run is byte-identical',
  canonicalJson(withoutFact) === canonicalJson(await evaluate({ jurisdictions: ['EU'] })),
);

const context = { jurisdictions: ['EU'], facts: { organization: { retentionPeriodDays: 365 } } };
const withFact = await evaluate(context);
print('Run 2, fact supplied', withFact);
check(
  'both rules pass',
  withFact.findings.every((f) => f.outcome === 'pass'),
);
check(
  'repeat run is byte-identical',
  canonicalJson(withFact) === canonicalJson(await evaluate(context)),
);
check('report carries the disclaimer', withFact.disclaimer.includes('not legal advice'));
check('no raw values in the report', !JSON.stringify(withFact).includes('ana@example.com'));

console.log(`\n${withoutFact.disclaimer}`);
console.log(ok ? '\nPhase 1 gate: PASSED' : '\nPhase 1 gate: FAILED');
process.exit(ok ? 0 : 1);
