# @worldcheck/core

The WorldCheck engine. It runs rules against your data and produces an explainable, reproducible report. It contains the rule contracts, the rule registry and evaluator, JSON and CSV input, declarative checks, masking, hashing and the plain-text report.

- **No runtime dependencies.** Runs on Node.js 22.12+ and in browsers; it avoids Node-only APIs.
- **Five outcomes.** Every rule result is `pass`, `fail`, `unknown`, `not_assessed` or `not_applicable`. A missing fact gives `unknown`, never `pass`.
- **Reproducible.** The same input and the same rule and engine versions give the same report, apart from its timestamp. Pass a fixed clock to make it byte-identical.
- **No raw values in reports.** Findings carry field paths and masked values, such as `a***@***.com`.
- **Safe with untrusted input.** Size, depth and time limits, screened regular expressions, protection against prototype pollution, and no `eval`, network calls or telemetry.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Install

```sh
npm install @worldcheck/core@next
```

Most projects also install one or more rule packages: [`@worldcheck/quality`](https://www.npmjs.com/package/@worldcheck/quality), [`@worldcheck/privacy`](https://www.npmjs.com/package/@worldcheck/privacy), [`@worldcheck/integrity`](https://www.npmjs.com/package/@worldcheck/integrity) or [`@worldcheck/packs`](https://www.npmjs.com/package/@worldcheck/packs). For the command line, install [`@worldcheck/cli`](https://www.npmjs.com/package/@worldcheck/cli).

## Quick start

```ts
import { Engine, jsonDataset, formatReport } from '@worldcheck/core';

const customers = jsonDataset('customers', [
  { id: 1, email: 'ana@example.com', country: 'PT' },
  { id: 2, email: 'not-an-email', country: 'XX' },
]);

const engine = new Engine();

// A declarative rule: data, not code, so it can live in a JSON file.
engine.registry.register({
  id: 'acme.customers.email-format',
  version: '1.0.0',
  domain: 'quality',
  title: 'Customer emails are well formed',
  severity: 'medium',
  status: 'approved',
  check: { type: 'format', dataset: 'customers', field: 'email', format: 'email' },
});

// A rule written in code, which needs a fact about the organization.
engine.registry.register({
  id: 'acme.privacy.retention-defined',
  version: '1.0.0',
  domain: 'privacy',
  title: 'A retention period is defined',
  severity: 'high',
  status: 'approved',
  requires: { facts: ['privacy.retentionDays'] },
  evaluate: (ctx) => {
    const days = ctx.requireFact('privacy.retentionDays'); // missing fact: "unknown"
    return typeof days === 'number' && days > 0
      ? { outcome: 'pass' }
      : { outcome: 'fail', message: 'retentionDays must be a positive number' };
  },
});

const report = await engine.evaluate({ datasets: [customers] }); // no facts supplied
console.log(formatReport(report));
console.log(report.status); // "fail": one email is malformed, and the retention rule is "unknown"
```

## Concepts

| Term          | Meaning                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rule**      | Metadata (`id`, `version`, `domain`, `title`, `severity`, `status`, optional `references`, `requires`, `dependsOn`, `timeoutMs`, `tags`) plus either a `check` (declarative) or an `evaluate(ctx)` function (code). |
| **Dataset**   | `{ name, records }`, made with `jsonDataset` or `csvDataset`.                                                                                                                                                       |
| **Context**   | What the data alone can't tell: `facts` about the organization, `jurisdictions`, `asOf` date, `industry`, `purpose`, and version `pins`.                                                                            |
| **Finding**   | One rule's result: outcome, reason, message, masked evidence and references.                                                                                                                                        |
| **Report**    | All findings, a summary, the overall status (`pass`, `fail`, `review_required`, `not_assessed`), engine and rule versions, input fingerprints and the disclaimer.                                                   |
| **Lifecycle** | `draft`, `reviewed`, `approved`, `deprecated`. Draft rules only run with `{ includeDraft: true }`.                                                                                                                  |

## Declarative checks

A declarative rule names a check `type`; its parameters sit directly on the `check` object, next to `type`. `dataset` is optional and limits the check to one dataset. Field paths look like `email`, `address.city`, `items[*].sku` or `["first name"]`.

| `type`         | Parameters                                                                      | Passes when                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `required`     | `field` or `fields`, `allowEmpty`                                               | the fields are present, not null and not blank                                                                                                                                   |
| `type`         | `field`, `types`                                                                | values have one of the JSON types listed                                                                                                                                         |
| `format`       | `field`, `format` or `pattern` (+ `flags`)                                      | values match a named format (`email`, `date`, `date-time`, `uri`, `url`, `uuid`, `ipv4`, `ipv6`, `phone-e164`, `country-code`, `currency-code`) or a screened regular expression |
| `range`        | `field`, `min`, `max`, `exclusiveMin`, `exclusiveMax`, `minLength`, `maxLength` | numbers, dates or lengths are within bounds                                                                                                                                      |
| `enum`         | `field`, `values`, `ignoreCase`                                                 | values are in the list                                                                                                                                                           |
| `unique`       | `field` or `fields`, `ignoreCase`                                               | no value, or combination of values, repeats                                                                                                                                      |
| `expression`   | `expression`, `when`                                                            | a cross-field expression holds, such as `date(signup_date) <= as_of()`                                                                                                           |
| `record-count` | `min`, `max`                                                                    | the number of records is within bounds                                                                                                                                           |
| `reference`    | `field` or `fields`, `target: { dataset, field }`, `ignoreCase`                 | every reference points to an existing record                                                                                                                                     |
| `checksum`     | `field`, `algorithm` (`luhn`, `iban`, `gtin`, `isbn10`, `isbn13`)               | check digits are valid                                                                                                                                                           |
| `fact`         | (used by rule packs)                                                            | a fact about the organization has the expected value                                                                                                                             |

A check with bad parameters reports `not_assessed` with the problem, instead of crashing. Expressions are interpreted, never turned into code. A missing value inside an expression gives `unknown`, not a pass.

## Input

```ts
import { createReadStream } from 'node:fs';
import { csvDataset, jsonDataset, parseJson } from '@worldcheck/core';

const fromCsv = await csvDataset('customers', createReadStream('customers.csv'), {
  inferTypes: true, // read 42 and true as values; default keeps every value as text
});
const fromJson = jsonDataset('orders', parseJson('{"data":{"orders":[{"id":"o-1"}]}}'), {
  recordsPath: 'data.orders',
});
```

`csvDataset` reads its input as it streams: a string, or any iterable or async iterable of strings or bytes, which includes Node.js read streams. Problems such as a bad UTF-8 sequence or a ragged row are recorded on the dataset and reported by the rules; they don't stop the run. Default limits are 5,000,000 records, 64 levels of nesting and 256 Mi characters for JSON. You can lower them through the `limits` (JSON) and `maxRecords` / `maxFieldLength` / `maxColumns` (CSV) options. `parseJson` errors give the position and kind of problem, never the input text.

## Engine options

```ts
const engine = new Engine({
  clock: () => new Date('2026-12-21T09:00:00Z'), // fixed timestamp, byte-identical reports
  defaultTimeoutMs: 10_000, // per rule; a rule can set its own timeoutMs
  concurrency: 8, // rules run in parallel when their dependencies allow
  maxEvidencePerFinding: 20,
});

const report = await engine.evaluate(
  { datasets: [customers] },
  { facts: { privacy: { retentionDays: 730 } }, asOf: '2026-12-21', jurisdictions: ['EU'] },
  { domains: ['quality'], includeDraft: false },
);
```

Every rule runs isolated: an exception or a timeout becomes `not_assessed` for that rule only. Rules that depend on a failed rule are skipped with a reason. Time limits are cooperative: built-in checks check the clock as they loop, and code rules should call `ctx.checkTime()` in long loops.

## API

**Engine and rules:** `Engine`, `createEngine`, `RuleRegistry`, `validateRule`, `validateContext`, `RULE_ID_PATTERN`, `SEVERITIES`, `LIFECYCLE_STATUSES`, `MAX_RULE_TIMEOUT_MS`.

**Reports:** `formatReport` (plain text), `summarize`, `overallStatus`, `explainStatus`, `canonicalJson`, `DISCLAIMER`, `ENGINE_NAME`, `ENGINE_VERSION`.

**Input:** `jsonDataset`, `csvDataset`, `parseJson`, `DEFAULT_LIMITS`, `FORBIDDEN_INPUT_KEYS`, `InputError`.

**Facts:** `lookupFact`, `listFactKeys`, `FACT_KEY_PATTERN`.

**Field paths:** `select`, `parseSelector`, `resolveSelector`, `formatPath`, `SelectorError`.

**Values:** `maskValue`, `maskString`, `jsonType`, `matchesFormat`, `FORMAT_NAMES`, `COUNTRY_CODES`, `CURRENCY_CODES`.

**Regular expressions:** `compileSafeRegex`, `safeTest`, `isSafePattern`, `checkPatternSafety`, `UnsafeRegexError`, `MAX_PATTERN_LENGTH`.

**Hashing and checksums:** `sha256Hex`, `hmacSha256Hex`, `canonicalHash`, `datasetFingerprint`, `luhnValid`, `ibanValid`, `gtinValid`, `isbn10Valid`, `isbn13Valid`, `checksumValid`.

**Versions:** `compareSemver`, `isSemver`.

**Errors:** `WorldCheckError` and its subclasses `RuleValidationError`, `ContextValidationError`, `DuplicateRuleError`, `DependencyCycleError`, `MissingFactError`, `RuleTimeoutError`, `VersionPinError`.

All types (`Rule`, `CodeRule`, `DeclarativeRule`, `EvaluationContext`, `Finding`, `EvaluationReport`, …) are exported too. JSON Schemas for declarative rules, contexts, findings and reports ship in the package's `schemas/` folder.

The `@worldcheck/core/extend` entry point holds helpers for writing new check types and rule packages. It is **experimental**: it may change in a minor release.

## License

Apache-2.0
