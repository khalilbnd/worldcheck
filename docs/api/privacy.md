---
description: Reference for @worldcheck/privacy - personal data detection, masking, keyed pseudonymization, the privacy rules and the personal-data check type.
---

# @worldcheck/privacy

Personal data detection with confidence scores, classification, masking,
keyed pseudonymization, six privacy rules and the `personal-data` check type
that the jurisdiction packs use.

```ts
import { Engine } from '@worldcheck/core';
import { detectPersonalData, maskDataset, registerPrivacy } from '@worldcheck/privacy';
```

How detection scores fields, and what each rule needs, is in the
[Privacy and integrity](../guide/privacy-integrity.md) guide.

## `registerPrivacy()`

```ts
function registerPrivacy(engine: Engine, options?: PrivacyOptions): Engine;

interface PrivacyOptions {
  /** Passed to detection: threshold, sample size, free-text scanning, extra categories. */
  detection?: DetectionOptions;
}
```

Registers the privacy rules and, unless it is already there, the
`personal-data` check type. Returns the engine for chaining.

`privacyRules(options)` returns the rules without registering them, and
`PRIVACY_RULE_IDS` lists their ids:

```text
privacy.free-text.personal-data   privacy.payment-cards.unmasked
privacy.government-ids.basis      privacy.retention.period
privacy.inventory.declared        privacy.special-category.basis
```

## `detectPersonalData()`

```ts
function detectPersonalData(
  datasets: readonly Dataset[],
  options?: DetectionOptions,
): DetectionResult;
```

Scores every field against the personal data categories, by its name and by a
sample of its values, and searches free-text fields for embedded emails, phone
numbers, card numbers and IBANs. Results are deterministic and sorted.

| Option         | Default | Meaning                                                     |
| -------------- | ------- | ----------------------------------------------------------- |
| `threshold`    | `0.5`   | Minimum confidence to report a category                     |
| `sampleSize`   | `1000`  | Values examined per field for the value signal              |
| `scanFreeText` | `true`  | Search free-text fields for embedded personal data          |
| `maxEmbedded`  | `10000` | Embedded matches kept                                       |
| `categories`   | `[]`    | Your own `PiiCategory` objects, checked after the built-ins |

**Returns** a `DetectionResult`:

```ts
interface DetectionResult {
  fields: FieldDetection[]; // one per field with a category at or above the threshold
  embedded: EmbeddedMatch[]; // personal data inside free text
  datasets: { dataset: string; classification: Classification }[];
}

interface FieldDetection {
  dataset: string;
  path: string; // array positions as [*]
  values: number; // non-blank values seen
  categories: {
    category: string;
    sensitivity: Sensitivity;
    confidence: number;
    signals: string[];
  }[];
  classification: 'unclassified' | 'personal' | 'sensitive' | 'special-category';
}
```

```ts
const detection = detectPersonalData([customers]);
detection.fields.map((f) => [f.path, f.classification, f.categories[0]?.confidence]);
// [['card_number', 'sensitive', 0.95], ['email', 'personal', 0.96], ['full_name', 'personal', 0.8]]
detection.embedded.map((e) => [e.record, e.path, e.category]); // [[1, 'notes', 'phone']]
```

`EmbeddedMatch.text` holds the matched text so it can be masked. Never put it
in a report as it is.

## `maskFor()`

```ts
function maskFor(category: string, value: JsonValue | undefined): string;
```

A category-aware partial mask that keeps the shape of a value and hides it:

| Category                       | Input                    | Mask           |
| ------------------------------ | ------------------------ | -------------- |
| `email`                        | `ana.silva@example.com`  | `a***@***.com` |
| `phone`                        | `+213 555 12 34 56`      | `***56`        |
| `payment-card`                 | `4111111111111111`       | `****1111`     |
| `bank-account`                 | `DE89370400440532013000` | `DE***3000`    |
| names, ids, special categories | `Ana Silva`              | `****`         |

## `pseudonymize()`

```ts
function pseudonymize(value: JsonValue, key: string): string;
const MIN_PSEUDONYM_KEY_LENGTH = 16;
```

A keyed pseudonym: `tok_` and the first 16 hex digits of HMAC-SHA-256 of the
value's canonical JSON. The same value and key always give the same token, so
joins across datasets still work. There is deliberately no unkeyed variant:
emails and phone numbers can be recovered from a plain hash by guessing. Keep
the key secret and away from the data.

**Throws** `RangeError` when the key is shorter than 16 characters.

```ts
pseudonymize('ana.silva@example.com', process.env.PSEUDONYM_KEY!); // 'tok_' + 16 hex digits
```

## `maskDataset()`

```ts
function maskDataset(
  dataset: Dataset,
  detection: DetectionResult,
  options?: MaskDatasetOptions,
): Dataset;

interface MaskDatasetOptions {
  strategy?: 'mask' | 'redact' | 'pseudonymize'; // default 'mask'
  key?: string; // required for 'pseudonymize'
}
```

Returns a copy of the dataset with detected personal data masked
(`maskFor`), redacted (`[REDACTED]`) or pseudonymized. Each field is handled by
its most confident category, and personal data inside free text is replaced
in place. Use it to share a sample of a dataset without its personal data.

```ts
const safe = maskDataset(customers, detectPersonalData([customers]));
safe.records[1];
// { customer_id: 'C002', full_name: '****', email: 'k***@***.com', country: 'DZ',
//   card_number: '****1111', notes: 'call ***56' }
```

**Throws** `RangeError` for `pseudonymize` with a missing or short key, before
any record is touched.

## `personalDataCheck()`

```ts
function personalDataCheck(options?: DetectionOptions): CheckHandler;
```

The handler for the `personal-data` declarative check type, which
`registerPrivacy` registers. It is a fact condition that applies only when
matching personal data is detected: `categories` (ids or prefixes such as
`special.`), `sensitivity`, `then` (required) and `when`. See
[Rule packs](../guide/rule-packs.md#rules).

## Categories and classification

```ts
const PII_CATEGORIES: readonly PiiCategory[]; // the 19 built-in categories
const CLASSIFICATION_ORDER: readonly Classification[];
function maxClassification(a: Classification, b: Classification): Classification;
```

Add your own categories through `DetectionOptions.categories`:

```ts
interface PiiCategory {
  id: string; // for example 'loyalty-id'
  label: string;
  sensitivity: 'personal' | 'sensitive' | 'special-category';
  name: (tokens: string[], key: string) => boolean; // tests the field name, split into tokens
  nameWeight: number; // confidence from a matching name, 0 to 1
  value?: (text: string) => boolean; // value test, when values are recognisable
  valueNeedsName?: boolean; // count values only when the name matches too
}
```

## Experimental

`detectCached`, `looksLikeCardNumber` and `looksLikePhone` are exported for
the rules' own use and may change in a minor release.
