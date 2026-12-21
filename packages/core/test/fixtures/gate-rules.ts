import type { CodeRule, Dataset } from '../../src/index.js';

/** Hand-written rule 1: the customers dataset must contain records. */
export const recordsPresent: CodeRule = {
  id: 'demo.customers.records-present',
  version: '1.0.0',
  domain: 'quality',
  title: 'Customer dataset is not empty',
  severity: 'high',
  status: 'approved',
  remediation: 'Supply a customers dataset with at least one record.',
  evaluate: (ctx) => {
    const customers = ctx.dataset('customers');
    if (customers === undefined) {
      return { outcome: 'unknown', message: 'No dataset named "customers" was supplied.' };
    }
    return customers.records.length > 0
      ? { outcome: 'pass', message: `${customers.records.length} customer records found.` }
      : { outcome: 'fail', message: 'The customers dataset has no records.' };
  },
};

/** Hand-written rule 2: a retention period must be defined (needs a fact). */
export const retentionDefined: CodeRule = {
  id: 'demo.privacy.retention-period-defined',
  version: '1.0.0',
  domain: 'privacy',
  title: 'A retention period is defined for customer data',
  severity: 'medium',
  status: 'approved',
  requires: { facts: ['organization.retentionPeriodDays'] },
  dependsOn: ['demo.customers.records-present'],
  references: [{ source: 'Example policy', citation: 'Section 4.2' }],
  remediation: 'Record how many days customer data is kept.',
  evaluate: (ctx) => {
    const days = ctx.requireFact('organization.retentionPeriodDays');
    return typeof days === 'number' && Number.isInteger(days) && days > 0
      ? { outcome: 'pass', message: `Retention period is ${days} days.` }
      : { outcome: 'fail', message: 'Retention period must be a positive whole number of days.' };
  },
};

export const customers: Dataset = {
  name: 'customers',
  records: [
    { id: 'c1', email: 'ana@example.com', country: 'DZ' },
    { id: 'c2', email: 'ben@example.org', country: 'FR' },
  ],
};

export const fixedClock = (): Date => new Date('2026-12-21T09:00:00.000Z');
