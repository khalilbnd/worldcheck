# Data quality: input, declarative rules and the quality package

This guide covers what Phase 2 added: reading JSON and CSV, addressing fields, writing declarative rules, and the `@worldcheck/quality` rules. For how rules are run and results combined, see the [evaluator specification](../architecture/evaluator.md).

## Reading data

A `Dataset` is a name plus an array of records. Both adapters return frozen, null-prototype records, so input cannot reach `Object.prototype`. Keys named `__proto__` or `constructor` are rejected.

### JSON

```ts
import { jsonDataset } from '@worldcheck/core';

const customers = jsonDataset('customers', text); // a JSON array of objects
const orders = jsonDataset('orders', text, { recordsPath: 'data.orders' });
```

`text` may be a string or an already parsed value. The default limits are 256 Mi characters, a nesting depth of 64 and 5 million records. You can lower them with `limits`.

### CSV (streaming)

```ts
import { createReadStream } from 'node:fs';
import { csvDataset } from '@worldcheck/core';

const customers = await csvDataset('customers', createReadStream('customers.csv'));
```

The source can be a string, or an iterable or async iterable of strings or `Uint8Array` chunks. A Node stream or a web `ReadableStream` both work. The parser follows RFC 4180: quoted fields, escaped quotes, line breaks inside quotes, and CRLF or LF endings. It decodes UTF-8 strictly and drops a byte-order mark.

| Option           | Default | Meaning                                                |
| ---------------- | ------- | ------------------------------------------------------ |
| `delimiter`      | `,`     | One character, for example `;` or `\t`                 |
| `inferTypes`     | `false` | Turn exact numbers and `true`/`false` into JSON values |
| `maxRecords`     | 5 M     | Stop with an error beyond this                         |
| `maxFieldLength` | 1 Mi    | Characters per field                                   |
| `maxColumns`     | 10 000  | Columns per row                                        |
| `maxIssues`      | 1 000   | Input issues kept before recording `issues_truncated`  |

Values stay text unless you set `inferTypes`. Even with it set, numbers with leading zeros (such as postcodes) and integers too large to be exact stay text.

The parser records problems it can tolerate instead of failing. They go in `dataset.source.issues`, and the rule `quality.input.parse-issues` reports them:

- `ragged_row`: a row with too few or too many fields
- `duplicate_header`: renamed to `name_2`
- `empty_header`: renamed to `column_N`
- `header_whitespace`
- `unterminated_quote`, `quote_in_unquoted_field`, `text_after_quote`

## Field paths

Rules and evidence name fields with one path syntax:

| Selector                     | Meaning                                 |
| ---------------------------- | --------------------------------------- |
| `email`                      | Top-level field                         |
| `address.city`               | Nested field                            |
| `tags[0]`                    | First array element                     |
| `items[*].sku`               | Every element (not allowed in `unique`) |
| `["first name"]`, `a["x.y"]` | Keys with spaces, dots or brackets      |

Paths in evidence are concrete (`items[2].sku`) and stable: the same record gives the same path on every run.

## Declarative rules

A declarative rule is plain JSON. It has the same metadata as a code rule, and a `check` instead of a function:

```json
{
  "id": "example.customers.status-values",
  "version": "1.0.0",
  "domain": "quality",
  "title": "Customer status is active or paused",
  "severity": "medium",
  "status": "approved",
  "check": {
    "type": "enum",
    "dataset": "customers",
    "field": "status",
    "values": ["active", "paused"]
  },
  "remediation": "Map other statuses to active or paused."
}
```

Every check accepts `dataset`, a dataset name. Without it the check runs on all datasets. When the named dataset was not supplied, the result is `unknown`, not `pass`. A check whose parameters are invalid gives `not_assessed` with reason `invalid_check`. The engine does not throw for this, and the problem is named in the finding.

| `type`         | Parameters                                                                                                        | Fails when                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `required`     | `field` or `fields`; `allowEmpty` (default `false`)                                                               | A value is missing, `null` or blank text    |
| `type`         | `field`; `types`: `string`, `number`, `integer`, `boolean`, `object`, `array`, `null`                             | A present value has another type            |
| `format`       | `field`; `format` (below) or `pattern` plus optional `flags` (`i`, `m`, `s`)                                      | A present value does not match              |
| `range`        | `field`; `min`, `max`, `exclusiveMin`, `exclusiveMax` (numbers, ISO dates or `"$asOf"`); `minLength`, `maxLength` | A value is out of bounds                    |
| `enum`         | `field`; `values`; `ignoreCase`                                                                                   | A present value is not listed               |
| `unique`       | `field` or `fields` (combined key); `ignoreCase`                                                                  | Two records share a value                   |
| `expression`   | `expression`; optional `when` (only records where it is true are checked)                                         | The expression is false for a record        |
| `record-count` | `min`, `max`                                                                                                      | The dataset has too few or too many records |

Formats: `email`, `date`, `date-time`, `uri`, `url`, `uuid`, `ipv4`, `ipv6`, `phone-e164`, `country-code` (ISO 3166-1 alpha-2), `currency-code` (ISO 4217).

Missing values are the business of `required`. The other checks skip them, so one empty field is not reported by five rules.

### Expressions

`expression` checks use a small language. It is parsed and interpreted, never compiled to JavaScript.

```text
date(signup_date) <= as_of()
status == 'closed' || is_null(closed_at) == false
len(trim(name)) >= 2 && lower(country) in ['dz', 'fr']
days(date(delivered_at) - date(ordered_at)) <= 30
```

- **Fields:** `name`, `a.b`, `a[0]`, `field('odd key')`.
- **Operators:** `|| && == != < <= > >= in + - * / % !`, unary `-`.
- **Literals:** numbers, `'text'`, `[lists]`, `true`, `false`, `null`.
- **Functions:**
  - `len`, `lower`, `upper`, `trim`
  - `is_null`, `is_empty`
  - `number`, `date` (ISO date to a timestamp), `days` (milliseconds to days), `as_of`
  - `abs`, `min`, `max`, `coalesce`
  - `contains`, `starts_with`, `ends_with`
  - `matches(x, 'pattern', 'flags')`

Logic has three values. A comparison with a missing value is neither true nor false, and a record where the expression is undecided counts towards `unknown`, never towards `pass`. A date-time without a time zone is not a date, so results do not depend on the machine's time zone.

Limits: 2 000 characters, 1 000 tokens and a nesting depth of 48.

### Regular expressions

Patterns come from rule files, which may be untrusted, so the engine screens each pattern before compiling it. It rejects:

- back-references and look-arounds
- nested variable repetition such as `(a+)+`
- repeated groups that contain alternation
- bounds above 1 000
- patterns longer than 500 characters

Patterns always run in Unicode mode, and values longer than 10 000 characters are not tested, which gives `unknown`. This removes the usual catastrophic-backtracking shapes. It cannot prove every pattern fast: a time limit per rule still applies.

## `@worldcheck/quality`

```ts
import { Engine } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';

const engine = registerQuality(new Engine(), { missingValueThreshold: 0.2 });
```

It adds 19 heuristic rules and the `json-schema` check type. Rules that look at particular kinds of field, such as email or currency, find them by name: `email`, `customer_email` and `contactEmail` all match. When no such field exists, the result is `not_applicable`.

| Rule                                    | Checks                                                    |
| --------------------------------------- | --------------------------------------------------------- |
| `quality.input.parse-issues`            | The input was read without problems                       |
| `quality.dataset.not-empty`             | Each dataset has records                                  |
| `quality.fields.missing-values`         | No field is missing in more than the threshold of records |
| `quality.fields.empty`                  | No field is empty in every record                         |
| `quality.fields.mixed-types`            | Each field holds one JSON type                            |
| `quality.records.duplicates`            | No exact duplicate records                                |
| `quality.records.blank`                 | No records without any value                              |
| `quality.values.surrounding-whitespace` | No leading or trailing spaces in text                     |
| `quality.values.control-characters`     | No control or invisible characters                        |
| `quality.values.placeholders`           | No `N/A`, `null`, `-`, `TBD` and similar placeholders     |
| `quality.ids.unique`                    | `id`-like fields are unique                               |
| `quality.email.format`                  | Email addresses are well formed                           |
| `quality.dates.format`                  | Date fields use ISO 8601                                  |
| `quality.dates.plausible-birth-dates`   | Birth dates are not in the future or over 130 years ago   |
| `quality.phone.format`                  | Phone numbers are plausible                               |
| `quality.country.codes`                 | Country fields hold ISO 3166-1 alpha-2 codes              |
| `quality.currency.codes`                | Currency fields hold ISO 4217 codes                       |
| `quality.url.format`                    | URL fields hold http(s) URLs                              |
| `quality.amounts.numeric`               | Amount and count fields hold plain numbers                |

### JSON Schema

```json
{
  "id": "acme.customers.schema",
  "version": "1.0.0",
  "domain": "quality",
  "title": "Customers match the schema",
  "severity": "high",
  "status": "approved",
  "check": {
    "type": "json-schema",
    "dataset": "customers",
    "schema": { "type": "object", "required": ["id"] }
  }
}
```

`draft` may be `4`, `7`, `2019-09` or `2020-12` (the default). Each record is validated on its own, and each failing value becomes a piece of evidence with its path and the failing keyword. The schema is screened first: unsafe patterns and references outside the schema are rejected, so a schema can never cause a network fetch.

## Reports as text

```ts
import { formatReport } from '@worldcheck/core';
console.log(formatReport(report, { maxEvidence: 5, listPassed: true, width: 100 }));
```

The text lists failed, unknown and not-assessed results first, with evidence, remediation and sources. Passed and not-applicable results follow, one line each. The disclaimer always comes last. Evidence shows masked values only.
