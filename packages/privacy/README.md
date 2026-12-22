# @worldcheck/privacy

Personal data detection, classification, masking, keyed pseudonymization and privacy rules for [WorldCheck](https://www.npmjs.com/package/@worldcheck/core).

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Install

```sh
npm install @worldcheck/core@next @worldcheck/privacy@next
```

## Quick start

```ts
import { Engine, jsonDataset, formatReport } from '@worldcheck/core';
import { registerPrivacy } from '@worldcheck/privacy';

const customers = jsonDataset('customers', [
  { id: 1, full_name: 'Ana Silva', email: 'ana@example.com', notes: 'call +351 912 345 678' },
  { id: 2, full_name: 'Omar Haddad', email: 'omar@example.org', notes: '' },
]);

const engine = registerPrivacy(new Engine());
const report = await engine.evaluate(
  { datasets: [customers] },
  {
    facts: {
      privacy: { declaredFields: ['customers.full_name', 'customers.email'], retentionDays: 730 },
    },
  },
);
console.log(formatReport(report));
```

Here `privacy.free-text.personal-data` fails, because a phone number sits in `notes`. The report shows the field path and a masked value, never the number itself.

## Detection

`detectPersonalData` scores every field from two signals: its name, and a sample of its values. It covers 11 categories: `email`, `phone`, `person-name`, `postal-address`, `date-of-birth`, `ip-address`, `geolocation`, `gender`, `national-id`, `payment-card` and `bank-account`. Free-text fields are also searched for embedded emails, phone numbers, card numbers and IBANs.

```ts
import { detectPersonalData } from '@worldcheck/privacy';

const result = detectPersonalData([customers], { threshold: 0.5 });
for (const field of result.fields) {
  console.log(
    field.dataset,
    field.path,
    field.classification,
    field.categories.map((c) => `${c.category} ${c.confidence}`),
  );
}
```

Each detected field gets a confidence from 0 to 1 per category, and a classification: `personal`, `sensitive` or `special-category` (`unclassified` when nothing is found). Options: `threshold` (default 0.5), `sampleSize`, `scanFreeText`, `maxEmbedded`, and `categories` to add your own.

Detection is heuristic. It can miss personal data in oddly named fields, and it can flag fields that aren't personal. Findings say "detected" for that reason.

## Masking and pseudonymization

```ts
import { maskDataset, maskFor, pseudonymize } from '@worldcheck/privacy';

maskFor('email', 'ana@example.com'); // "a***@***.com"
maskFor('payment-card', '4111111111111111'); // "****1111"

const key = 'a-secret-of-at-least-16-chars';
pseudonymize('ana@example.com', key); // "tok_" + 16 hex characters of a keyed HMAC-SHA-256; same key, same token

const safe = maskDataset(customers, result, { strategy: 'pseudonymize', key });
```

`maskDataset` returns a copy of a dataset with every detected field masked (`mask`, the default), removed (`redact`) or replaced by a keyed pseudonym (`pseudonymize`). Pseudonymization needs a secret key of at least 16 characters. An unkeyed hash of an email can be reversed by guessing, so none is offered.

## Rules

| Rule                              | Severity | Checks that                                                | Needs the fact                 |
| --------------------------------- | -------- | ---------------------------------------------------------- | ------------------------------ |
| `privacy.inventory.declared`      | medium   | Detected personal data fields are declared                 | `privacy.declaredFields`       |
| `privacy.special-category.basis`  | high     | A basis is recorded for special-category data              | `privacy.specialCategoryBasis` |
| `privacy.government-ids.basis`    | high     | A reason is recorded for holding government identifiers    | `privacy.governmentIdBasis`    |
| `privacy.free-text.personal-data` | medium   | Free-text fields contain no personal data                  |                                |
| `privacy.payment-cards.unmasked`  | high     | No full payment card numbers are stored                    |                                |
| `privacy.retention.period`        | medium   | Personal data is not kept longer than the retention period | `privacy.retentionDays`        |

A rule whose fact is missing reports `unknown`, never `pass`. Even when a basis is recorded, the finding says that a person still has to judge whether it is valid.

## API

- `registerPrivacy(engine, options?)`: registers the rules and the `personal-data` check type; returns the engine. `options.detection` sets the detection options.
- `privacyRules(options?)`, `PRIVACY_RULE_IDS`, `PRIVACY_RULES_VERSION`.
- `detectPersonalData(datasets, options?)`, `PII_CATEGORIES`, `CLASSIFICATION_ORDER`, `maxClassification`.
- `maskFor(category, value)`, `maskDataset(dataset, detection, options?)`, `pseudonymize(value, key)`, `MIN_PSEUDONYM_KEY_LENGTH`.
- `personalDataCheck`: the check handler.
- `detectCached`, `looksLikeCardNumber`, `looksLikePhone`: **experimental**; they may change in a minor release.

## License

Apache-2.0
