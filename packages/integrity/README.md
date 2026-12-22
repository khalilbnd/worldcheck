# @worldcheck/integrity

Integrity rules for [WorldCheck](https://www.npmjs.com/package/@worldcheck/core): references that point nowhere, wrong check digits, near-duplicate records, wrong line totals, dates out of order, and datasets that changed since their fingerprint was recorded.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Install

```sh
npm install @worldcheck/core@next @worldcheck/integrity@next
```

## Quick start

```ts
import { Engine, jsonDataset, formatReport } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';

const customers = jsonDataset('customers', [{ id: 'c1' }, { id: 'c2' }]);
const orders = jsonDataset('orders', [
  { id: 'o1', customer_id: 'c1', quantity: 2, unit_price: 5, total: 10 },
  { id: 'o2', customer_id: 'c9', quantity: 1, unit_price: 5, total: 7 },
]);

const engine = registerIntegrity(new Engine());
const report = await engine.evaluate({ datasets: [customers, orders] });
console.log(formatReport(report));
```

Here `integrity.references.orphans` fails, because order `o2` points to customer `c9`, which doesn't exist. `integrity.amounts.line-totals` fails too, because 1 × 5 isn't 7. Findings link to the records involved, by field path and masked value.

## Rules

| Rule                                | Severity | Checks that                                                                                                                                   |
| ----------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `integrity.references.orphans`      | high     | Fields such as `orders.customer_id` match a record in the dataset they name (`customers.id`). Relations are inferred from names.              |
| `integrity.identifiers.checksums`   | medium   | IBANs, payment card numbers, GTIN/EAN barcodes and ISBNs, found by field name, carry a correct check digit.                                   |
| `integrity.records.near-duplicates` | medium   | No records are the same once identifiers and timestamps are ignored and text is trimmed and lower-cased.                                      |
| `integrity.amounts.line-totals`     | high     | In datasets with quantity, unit price and total fields (and no discount, tax or shipping fields), total = quantity × unit price, within 0.01. |
| `integrity.dates.sequence`          | medium   | Pairs such as created/updated, start/end, ordered/shipped/delivered and opened/closed are in order within each record.                        |
| `integrity.datasets.fingerprint`    | high     | Each dataset hashes to the value recorded in the fact `integrity.expectedFingerprints`.                                                       |

A rule with no matching fields reports `not_applicable`. Exact duplicate records are reported by `quality.records.duplicates` in [`@worldcheck/quality`](https://www.npmjs.com/package/@worldcheck/quality).

## Fingerprints

A fingerprint is a SHA-256 hash over the dataset's records in canonical JSON, so the order of keys inside a record doesn't change it:

```ts
import { datasetFingerprint } from '@worldcheck/core';

const expected = { customers: datasetFingerprint(customers) }; // store this
// later:
await engine.evaluate(
  { datasets: [customers] },
  { facts: { integrity: { expectedFingerprints: expected } } },
);
```

A matching fingerprint shows that the data is the data that was recorded. It doesn't show that the data is true.

## Explicit references

Relations inferred from names cover the common cases. For any other relation, use core's declarative `reference` check:

```ts
engine.registry.register({
  id: 'acme.invoices.account',
  version: '1.0.0',
  domain: 'integrity',
  title: 'Invoices point to existing accounts',
  severity: 'high',
  status: 'approved',
  check: {
    type: 'reference',
    dataset: 'invoices',
    field: 'acct',
    target: { dataset: 'accounts', field: 'number' },
  },
});
```

## API

- `registerIntegrity(engine)`: registers the rules; returns the engine.
- `integrityRules()`, `INTEGRITY_RULE_IDS`, `INTEGRITY_RULES_VERSION`.
- `inferRelations(datasets)`, `checksumForField`, `datePairs`, `totalsFields`: **experimental** helpers the rules use; they may change in a minor release.

## License

Apache-2.0
