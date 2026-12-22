---
description: Reference for @worldcheck/integrity - registerIntegrity and the six integrity rules.
---

# @worldcheck/integrity

Six rules for referential integrity, check digits, near-duplicates, line
totals, date order and dataset fingerprints. Depends only on
`@worldcheck/core`.

```ts
import { Engine } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';

const engine = registerIntegrity(new Engine());
```

## `registerIntegrity()`

```ts
function registerIntegrity(engine: Engine): Engine;
```

Registers the integrity rules. Returns the engine for chaining.

## `integrityRules()`

```ts
function integrityRules(): CodeRule[];
const INTEGRITY_RULE_IDS: readonly string[];
const INTEGRITY_RULES_VERSION = '0.1.0';
```

| Rule                                | Checks                                                                                         | Needs                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `integrity.references.orphans`      | References such as `orders.customer_id` exist in `customers.id`; relations inferred from names | Two related datasets                      |
| `integrity.identifiers.checksums`   | IBAN, card number, GTIN/EAN/UPC and ISBN fields have valid check digits                        | Fields named for those identifiers        |
| `integrity.records.near-duplicates` | No record repeats another once ids and timestamps are ignored and text is normalized           |                                           |
| `integrity.amounts.line-totals`     | total = quantity × unit price, within 0.01                                                     | Quantity, price and total fields          |
| `integrity.dates.sequence`          | created ≤ updated, start ≤ end, ordered ≤ shipped ≤ delivered, and similar pairs               | Date field pairs                          |
| `integrity.datasets.fingerprint`    | Each dataset matches `integrity.expectedFingerprints[name]`                                    | The fact `integrity.expectedFingerprints` |

The full behavior of each rule is in the
[Privacy and integrity](../guide/privacy-integrity.md#integrity-rules) guide.
When the name-based inference does not fit your data, write explicit
`reference` and `checksum` declarative rules, which `@worldcheck/core` runs:

```json
{
  "type": "reference",
  "dataset": "orders",
  "field": "customer_id",
  "target": { "dataset": "customers", "field": "id" }
}
```

## Pinning a dataset with a fingerprint

`integrity.datasets.fingerprint` compares each dataset with a fingerprint you
recorded earlier, so a report shows whether the data changed:

```ts
import { datasetFingerprint } from '@worldcheck/core';

const expected = { customers: datasetFingerprint(customers) }; // store this
const report = await engine.evaluate(
  { datasets: [customers] },
  { facts: { integrity: { expectedFingerprints: expected } } },
);
```

## Experimental

`inferRelations`, `checksumForField`, `datePairs` and `totalsFields` expose the
name-based inference the rules use. They may change in a minor release.

```ts
function inferRelations(datasets: readonly Dataset[]): InferredRelation[];
// [{ dataset: 'orders', field: 'customer_id', target: 'customers', targetField: 'id' }]
```
