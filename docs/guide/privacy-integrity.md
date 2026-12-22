# Privacy and integrity

This guide covers `@worldcheck/privacy`, `@worldcheck/integrity` and the parts of `@worldcheck/core` they build on: hashing, checksums and the evidence model. For reading data and writing declarative rules, see the [data quality guide](data-quality.md).

::: info Technical checks, not legal analysis
These are technical checks. A privacy finding says what the data shows, or which recorded fact is missing. It does not say whether processing is lawful. Missing facts give `unknown`, never `pass`.
:::

```ts
import { createReadStream } from 'node:fs';
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';
import { registerPrivacy } from '@worldcheck/privacy';

const customers = await csvDataset('customers', createReadStream('customers.csv'));
const orders = await csvDataset('orders', createReadStream('orders.csv'));

const engine = registerIntegrity(registerPrivacy(new Engine()));
const report = await engine.evaluate(
  { datasets: [customers, orders] },
  { facts: { privacy: { declaredFields: ['customers.email'], retentionDays: 1095 } } },
);
console.log(formatReport(report));
```

A complete example is in [examples/customers-orders](../../examples/customers-orders/README.md).

## Detecting personal data

`detectPersonalData(datasets, options)` scores each field against a list of categories. It uses two signals:

- **Name:** the field name matches the category, for example `email`, `customer_phone` or `dateOfBirth`. Each category has a name weight between 0.5 and 0.8.
- **Values:** the share of sampled values that look like the category. This applies to categories with a value test, such as email addresses, phone numbers, IP addresses, card numbers with a valid Luhn digit, and IBANs with a valid check.

The signals are combined as `1 − (1 − name weight) × (1 − 0.9 × value share)`. The result, rounded to two decimals, is the confidence. A field is reported for a category when its confidence reaches the threshold, 0.5 by default.

| Category                                                                                                                                                                    | Sensitivity      | Found by                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------- |
| `email`, `phone`, `ip-address`                                                                                                                                              | personal         | name and values                                     |
| `person-name`, `postal-address`, `geolocation`, `gender`                                                                                                                    | personal         | name                                                |
| `date-of-birth`                                                                                                                                                             | personal         | name; date values add confidence only with the name |
| `national-id`                                                                                                                                                               | sensitive        | name (passport, SSN, national ID, tax ID…)          |
| `payment-card`, `bank-account`                                                                                                                                              | sensitive        | name and values (Luhn, IBAN check)                  |
| `special.health`, `special.religion`, `special.ethnicity`, `special.political`, `special.sexual-orientation`, `special.trade-union`, `special.biometric`, `special.genetic` | special-category | name                                                |

A field's classification is its most sensitive category: `unclassified`, `personal`, `sensitive` or `special-category`. `unclassified` means nothing was detected. It does not mean the field is safe to publish.

Free-text fields are also searched for embedded emails, phone numbers, card numbers and IBANs. A field counts as free text when it has a name like `notes`, `comment` or `description`, or when most of its values are long text with spaces.

Options: `threshold`, `sampleSize` (default 1000 values per field), `scanFreeText`, `maxEmbedded` and `categories` (your own categories, added to the built-in ones).

Detection is a heuristic. It misses personal data with uninformative names, such as a column `c7` holding first names, and can flag fields that are not personal. Declare what you know with facts, and treat detection as a second check.

## Masking and pseudonymization

- `maskFor(category, value)` gives a partial mask that keeps the shape and hides the value:
  - email: `a***@***.com`
  - phone: `***56`
  - card: `****1111`
  - IBAN: `DE***3000`
  - names, IDs and special categories: `****`
- `pseudonymize(value, key)` gives `tok_` followed by 16 hex digits of HMAC-SHA-256. The same value and key give the same token, so joins still work. The key must be at least 16 characters; keep it away from the data. There is deliberately no unkeyed hash, because emails and phone numbers can be recovered from one by guessing.
- `maskDataset(dataset, detection, { strategy: 'mask' | 'redact' | 'pseudonymize', key })` returns a masked copy. Each detected field is handled by its most confident category, and personal data inside free text is replaced in place.

Reports never contain raw values. Evidence carries field paths, masked values, categories and confidence scores.

## Privacy rules

| Rule                              | Fails when                                                     | Facts                                                      |
| --------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------- |
| `privacy.inventory.declared`      | A detected personal data field is not declared                 | `privacy.declaredFields`: list of `dataset.path` or `path` |
| `privacy.special-category.basis`  | — (unknown without the fact)                                   | `privacy.specialCategoryBasis`: text                       |
| `privacy.government-ids.basis`    | — (unknown without the fact)                                   | `privacy.governmentIdBasis`: text                          |
| `privacy.free-text.personal-data` | Notes or comments contain emails, phones, cards or IBANs       | —                                                          |
| `privacy.payment-cards.unmasked`  | Full card numbers are stored                                   | —                                                          |
| `privacy.retention.period`        | Records with personal data are older than the retention period | `privacy.retentionDays`: number                            |

The two "basis" rules pass when a basis is recorded. That means only that someone recorded one; whether it is valid needs human review, and the finding says so. Rules with nothing to judge, such as no special-category fields, are `not_applicable`.

Retention uses the first date field it finds in this order: last activity, last login, last seen, last order, updated, modified, closed, created, signup, registered, joined.

## Integrity rules

| Rule                                | Checks                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `integrity.references.orphans`      | `orders.customer_id` exists in `customers.id`. Relations are inferred from names.                                  |
| `integrity.identifiers.checksums`   | IBAN, card number, GTIN/EAN/UPC and ISBN fields have valid check digits                                            |
| `integrity.records.near-duplicates` | No record repeats another once ids and timestamps are ignored and text is normalized                               |
| `integrity.amounts.line-totals`     | total = quantity × unit price within 0.01 (skipped when discount, tax or shipping fields exist)                    |
| `integrity.dates.sequence`          | created ≤ updated, start ≤ end, ordered ≤ shipped ≤ delivered, opened ≤ closed, check-in ≤ check-out, issued ≤ due |
| `integrity.datasets.fingerprint`    | Each dataset matches `integrity.expectedFingerprints[name]`                                                        |

When the inferences do not fit your data, write explicit declarative rules instead:

```json
{ "type": "reference", "dataset": "orders", "field": "customer_id", "target": { "dataset": "customers", "field": "id" } }
{ "type": "checksum", "dataset": "payments", "field": "iban", "algorithm": "iban" }
```

`reference` also takes composite keys (`fields` and `target.fields`) and wildcards (`items[*].sku`). Numbers and text compare by their text, so `7` matches `"7"`. When the target dataset is missing, the result is `unknown`. `checksum` algorithms: `luhn`, `iban`, `gtin`, `isbn10`, `isbn13`, `isbn`.

## Hashing and fingerprints

The core has a synchronous SHA-256 in plain TypeScript, so it uses no host crypto APIs (see [ADR-007](../adr/007-hashing.md)).

- `canonicalHash(value)`: `sha256:` over canonical JSON (sorted keys). Key order does not matter.
- `datasetFingerprint(dataset)`: SHA-256 over each record's canonical JSON plus a line feed, in order. This is streamed record by record, so a large dataset is never serialized as a whole.
- `hmacSha256Hex(key, message)` and `sha256Hex(data)`.
- For building your own checks, `fingerprintRecords(records)` and the incremental `Sha256` class are in the experimental `@worldcheck/core/extend` entry point (see [API stability](./api-stability.md)).

Every report lists its inputs with name, format, record count and fingerprint. A fingerprint proves which data a report was produced from. It says nothing about whether that data is true. Turn fingerprints off with `new Engine({ fingerprintInputs: false })`.

## Evidence model

Evidence items carry, besides `dataset`, `record`, `path`, `maskedValue` and `note`:

- `category`: what the evidence is about, as a dotted name such as `pii.email`, `integrity.orphan`, `integrity.checksum`, `integrity.near-duplicate` or `privacy.retention`.
- `confidence`: 0 to 1, rounded to two decimals. Only heuristic detections have one.
- `related`: up to 10 other locations, such as the earlier record that a duplicate repeats.

The engine validates and copies only these fields, in a fixed order, and sorts evidence deterministically.
