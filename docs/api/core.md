---
description: Reference for @worldcheck/core - the Engine, the rule registry, JSON and CSV input, text reports, validation, field paths, masking, hashing, checksums and safe regular expressions.
---

# @worldcheck/core

The engine, rule contracts, input adapters, built-in declarative checks and
the text report. No runtime dependencies; runs in Node.js and browsers.

```ts
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
```

The contract types (`Rule`, `EvaluationContext`, `EvaluationReport` and the
rest) are on the [Types](./types.md) page, and the error classes on
[Errors](./errors.md).

## Engine

### `new Engine()`

```ts
class Engine {
  constructor(options?: EngineOptions);
  readonly registry: RuleRegistry;
  evaluate(
    input?: EvaluationInput,
    context?: EvaluationContext,
    options?: EvaluateOptions,
  ): Promise<EvaluationReport>;
  registerCheckType(type: string, handler: CheckHandler): void;
  checkTypes(): string[];
}
```

Evaluates registered rules against data and context and produces an
`EvaluationReport`. One engine can run many evaluations. The built-in
declarative check types (`required`, `type`, `format`, `range`, `enum`,
`unique`, `expression`, `record-count`, `reference`, `checksum` and `fact`) are
registered unless `builtinChecks` is `false`.

**`EngineOptions`**

| Option                  | Type                           | Default            | Meaning                                                                    |
| ----------------------- | ------------------------------ | ------------------ | -------------------------------------------------------------------------- |
| `registry`              | `RuleRegistry`                 | a new registry     | Rules to evaluate                                                          |
| `clock`                 | `() => Date`                   | `() => new Date()` | Time source. Fix it to get byte-identical reports.                         |
| `defaultTimeoutMs`      | `number`                       | `10000`            | Time limit for rules without `timeoutMs`; at most `600000`                 |
| `concurrency`           | `number`                       | `8`                | Rules running at once                                                      |
| `maxEvidencePerFinding` | `number`                       | `100`              | Evidence items kept per finding; the rest are counted in `evidenceOmitted` |
| `exposeErrorMessages`   | `boolean`                      | `false`            | Put messages thrown by rules into reports. They may quote raw values.      |
| `checkHandlers`         | `Record<string, CheckHandler>` | `{}`               | Extra declarative check types, by name                                     |
| `builtinChecks`         | `boolean`                      | `true`             | Register the built-in check types                                          |
| `fingerprintInputs`     | `boolean`                      | `true`             | Put a SHA-256 fingerprint of each dataset in `report.inputs`               |

**Throws** `WorldCheckError` with code `invalid_option` when a count or limit
is not a positive integer, or `defaultTimeoutMs` is above 600 000.

```ts
const engine = new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') });
```

### `createEngine()`

```ts
function createEngine(options?: EngineOptions): Engine;
```

Shorthand for `new Engine(options)`, handy where a factory is expected, as in
`runPackTests(pack, createEngine)`.

### `engine.evaluate()`

```ts
evaluate(
  input?: EvaluationInput,
  context?: EvaluationContext,
  options?: EvaluateOptions,
): Promise<EvaluationReport>;
```

Runs the selected rules and resolves with the report. A rule that throws, times
out or returns an invalid result becomes a `not_assessed` finding; it never
rejects the promise.

| Parameter | Type                                                | Meaning                                                    |
| --------- | --------------------------------------------------- | ---------------------------------------------------------- |
| `input`   | [`EvaluationInput`](./types.md#evaluationinput)     | `{ datasets }`, each with a unique `name`                  |
| `context` | [`EvaluationContext`](./types.md#evaluationcontext) | Jurisdictions, industry, purpose, facts, `asOf` and `pins` |
| `options` | `EvaluateOptions`                                   | Which rules to run                                         |

**`EvaluateOptions`**

| Option              | Type       | Meaning                                                         |
| ------------------- | ---------- | --------------------------------------------------------------- |
| `domains`           | `string[]` | Only rules in these domains                                     |
| `ruleIds`           | `string[]` | Only these rules                                                |
| `tags`              | `string[]` | Only rules with at least one of these tags, such as `pack:gdpr` |
| `includeDraft`      | `boolean`  | Also run rules whose status is `draft`. Default `false`.        |
| `includeDeprecated` | `boolean`  | Also run `deprecated` rules. Default `false`.                   |

Prerequisites (`dependsOn`) of selected rules are added to the run
automatically.

**Returns** a promise of an [`EvaluationReport`](./types.md#evaluationreport).

**Throws** (rejects with) `ContextValidationError` for an invalid context,
`VersionPinError` when `pins.engine` differs from this engine or a pinned rule
version is not registered, and `WorldCheckError` (`invalid_input`) when the
datasets are malformed or two share a name.

```ts
const report = await engine.evaluate(
  { datasets: [customers] },
  { jurisdictions: ['EU'], facts: { privacy: { retentionDays: 730 } }, asOf: '2026-12-21' },
  { domains: ['quality', 'privacy'] },
);
console.log(report.status, report.summary.outcomes);
```

### `engine.registerCheckType()`

```ts
registerCheckType(type: string, handler: CheckHandler): void;
```

Adds a declarative check type. `type` must match `^[a-z][a-z0-9-]*$`.
**Throws** `WorldCheckError` with `invalid_check_type` for a bad name or a
handler that is not a function, and `duplicate_check_type` when the type is
already registered. `checkTypes()` returns the registered types, sorted.

## RuleRegistry

```ts
class RuleRegistry {
  readonly size: number;
  register(rule: Rule): Rule;
  registerAll(rules: Iterable<Rule>): void;
  unregister(id: RuleId, version?: SemVer): boolean;
  get(id: RuleId, version?: SemVer): Rule | undefined;
  has(id: RuleId, version?: SemVer): boolean;
  versions(id: RuleId): SemVer[];
  list(): Rule[];
  select(selector?: RuleSelector): Rule[];
  applicable(context: EvaluationContext, asOf: IsoDate, selector?: RuleSelector): Rule[];
}
```

Holds rules by id and version. Every engine has one at `engine.registry`.

| Method        | Does                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------- |
| `register`    | Validates the rule and stores a frozen copy, which it returns                                 |
| `registerAll` | Registers several rules; stops at the first invalid one                                       |
| `unregister`  | Removes one version, or every version without `version`; returns whether anything was removed |
| `get`         | An exact version, or the latest without `version`                                             |
| `versions`    | Registered versions of a rule, ascending                                                      |
| `list`        | The latest version of every rule, sorted by id                                                |
| `select`      | Rules matching a `RuleSelector` (`domains`, `ruleIds`, `tags`, `pins`)                        |
| `applicable`  | Latest rules that apply to a context on a date                                                |

**Throws** from `register`: `RuleValidationError` (with every problem in
`issues`), `DuplicateRuleError` and `DependencyCycleError`. `select` throws
`VersionPinError` when a pinned version is not registered.

```ts
engine.registry.register({
  id: 'acme.customers.email-required',
  version: '1.0.0',
  domain: 'quality',
  title: 'Every customer has an email address',
  severity: 'high',
  status: 'approved',
  check: { type: 'required', dataset: 'customers', field: 'email' },
});
```

## Input

### `csvDataset()`

```ts
function csvDataset(name: string, source: TextSource, options?: CsvOptions): Promise<Dataset>;

type TextSource = string | Iterable<string | Uint8Array> | AsyncIterable<string | Uint8Array>;
```

Reads CSV into a dataset. The first row is the header. `source` can be a
string, a Node.js stream, a web `ReadableStream` or any iterable of text or
UTF-8 chunks; the text is read as a stream. Records are frozen null-prototype
objects keyed by header name. Tolerated problems, such as a row with too many
fields, go to `dataset.source.issues` instead of failing.

| Option           | Default   | Meaning                                                                 |
| ---------------- | --------- | ----------------------------------------------------------------------- |
| `delimiter`      | `,`       | One character                                                           |
| `inferTypes`     | `false`   | Read plain numbers and `true`/`false` as JSON values (`007` stays text) |
| `maxRecords`     | `5000000` | Data rows                                                               |
| `maxFieldLength` | `1048576` | Characters in one field                                                 |
| `maxColumns`     | `10000`   | Columns in one row                                                      |
| `maxIssues`      | `1000`    | Issues recorded before the rest are only counted                        |

**Throws** (rejects with) `InputError` for text that is not valid UTF-8, an
invalid delimiter, a limit exceeded or a forbidden column name such as
`__proto__`.

```ts
import { createReadStream } from 'node:fs';

const customers = await csvDataset('customers', 'id,name\n1,Ana\n2,Karim,extra\n', {
  inferTypes: true,
});
customers.records; // [{ id: 1, name: 'Ana' }, { id: 2, name: 'Karim' }]
customers.source?.issues; // [{ code: 'ragged_row', message: 'Row has 3 fields; the header has 2', line: 3, record: 1 }]

const big = await csvDataset('orders', createReadStream('orders.csv'));
```

### `jsonDataset()`

```ts
function jsonDataset(name: string, source: unknown, options?: JsonDatasetOptions): Dataset;
```

Builds a dataset from JSON text or an already parsed value: an array of
objects, or a single object. `options.recordsPath` is a field path to the array
inside the document; `options.limits` lowers the [input limits](#parsejson).

**Throws** `InputError` when the JSON is invalid, exceeds a limit, contains a
forbidden key, when `recordsPath` does not match exactly one value, or when a
record is not an object.

```ts
const orders = jsonDataset('orders', '{"data":{"orders":[{"id":1},{"id":2}]}}', {
  recordsPath: 'data.orders',
});
orders.records.length; // 2
```

### `parseJson()`

```ts
function parseJson(text: string, limits?: InputLimits): JsonValue;

interface InputLimits {
  maxChars?: number; // default 268435456 (256 Mi)
  maxDepth?: number; // default 64
  maxRecords?: number; // default 5000000
}
```

Parses JSON into null-prototype objects and rejects the keys `__proto__` and
`constructor`. `DEFAULT_LIMITS` holds the defaults and
`FORBIDDEN_INPUT_KEYS` the rejected keys. Error messages give the kind of
problem, never the input around it:

```ts
parseJson('{"email": bob@example}');
// InputError: Invalid JSON: unexpected character
```

## Reports

### `formatReport()`

```ts
function formatReport(report: EvaluationReport, options?: FormatReportOptions): string;
```

Renders a report as plain text: failed, unknown and not-assessed findings first
with evidence, remediation and sources, then passed and not-applicable ones,
then the disclaimer.

| Option        | Default | Meaning                                           |
| ------------- | ------- | ------------------------------------------------- |
| `maxEvidence` | `5`     | Evidence lines per finding                        |
| `listPassed`  | `true`  | List passed and not-applicable rules one per line |
| `width`       | `100`   | Line width for wrapping                           |

For HTML, use [`formatReportHtml`](./report.md#formatreporthtml).

### `overallStatus()`, `summarize()`, `explainStatus()`

```ts
function overallStatus(findings: readonly Finding[]): OverallStatus;
function summarize(findings: readonly Finding[]): ReportSummary;
function explainStatus(status: OverallStatus): string;
const DISCLAIMER: string;
```

The functions the engine uses to fill `status`, `summary` and
`statusExplanation`, for when you combine or filter findings yourself.
`DISCLAIMER` is the fixed text every report carries.

```ts
explainStatus('review_required');
// 'No check failed, but at least one could not be decided (unknown, error, timeout or an
//  unmet prerequisite). A person needs to review those findings.'
```

## Validation

```ts
function validateRule(input: unknown): Rule;
function validateContext(input: unknown): EvaluationContext;
function isIsoDate(value: unknown): value is string;
const RULE_ID_PATTERN: RegExp;
const SEVERITIES: readonly Severity[];
const LIFECYCLE_STATUSES: readonly LifecycleStatus[];
const MAX_RULE_TIMEOUT_MS = 600000;
```

`validateRule` returns a frozen copy of a valid rule and throws
`RuleValidationError` listing every problem. `validateContext` does the same
for a context and throws `ContextValidationError`. Use them to check rule files
in CI before running anything. `isIsoDate` is true only for real calendar dates:

```ts
isIsoDate('2026-02-28'); // true
isIsoDate('2026-02-30'); // false
```

## Facts

```ts
function lookupFact(facts: JsonObject | undefined, key: string): JsonValue | undefined;
function listFactKeys(facts: JsonObject | undefined, maxDepth?: number): string[];
const FACT_KEY_PATTERN: RegExp;
```

`lookupFact` follows a dot-separated key through own properties only, and
treats `null` as absent. `listFactKeys` returns the keys of every supplied leaf,
sorted, without values; reports use it to say which facts were supplied.

```ts
lookupFact({ privacy: { retentionDays: 730 } }, 'privacy.retentionDays'); // 730
listFactKeys({ privacy: { retentionDays: 730 }, security: { encryptionAtRest: true } });
// ['privacy.retentionDays', 'security.encryptionAtRest']
```

## Field paths

```ts
function select(root: JsonValue, selector: string): PathMatch[];
function parseSelector(selector: string): PathSegment[];
function resolveSelector(root: JsonValue, segments: readonly PathSegment[]): PathMatch[];
function formatPath(segments: readonly PathSegment[]): string;

interface PathMatch {
  path: string;
  value: JsonValue | undefined;
}
```

The path syntax of rules and evidence: `email`, `address.city`, `tags[0]`,
`items[*].sku`, `["first name"]`. `select` returns every concrete match; a
missing field gives one match whose `value` is `undefined`, so a missing field
can be told from a present one. Invalid selectors throw `SelectorError`.

```ts
select({ items: [{ sku: 'A' }, { sku: 'B' }] }, 'items[*].sku');
// [{ path: 'items[0].sku', value: 'A' }, { path: 'items[1].sku', value: 'B' }]
select({ a: 1 }, 'b'); // [{ path: 'b', value: undefined }]
```

## Masking

```ts
function maskValue(value: JsonValue | undefined): string;
function maskString(value: string): string;
function jsonType(
  value: JsonValue | undefined,
): 'missing' | 'null' | 'string' | 'number' | 'boolean' | 'array' | 'object';
```

Use these for any value that goes into evidence. `maskString` keeps the first
and last characters; strings of four characters or fewer are fully masked.
`maskValue` masks strings the same way and shows only the type of numbers.
Category-aware masks, such as `****1111` for a card, are in
[`@worldcheck/privacy`](./privacy.md#maskfor).

```ts
maskString('ana.silva@example.com'); // 'a***m'
maskString('Ana'); // '****'
maskValue(4111111111111111); // '<number>'
maskValue(undefined); // '(missing)'
```

## Hashing

```ts
function sha256Hex(data: string | Uint8Array): string;
function hmacSha256Hex(key: string | Uint8Array, message: string | Uint8Array): string;
function canonicalHash(value: unknown): string;
function datasetFingerprint(dataset: { readonly records: readonly unknown[] }): string;
function canonicalJson(value: unknown): string;
```

A SHA-256 in plain TypeScript, so no host crypto API is needed
([ADR-007](../adr/007-hashing.md)). `canonicalJson` serializes with sorted keys
and no whitespace; `canonicalHash` is `sha256:` over it, so key order never
changes a hash. `datasetFingerprint` hashes each record's canonical JSON plus a
line feed, in order, one record at a time.

```ts
canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] }); // '{"a":[2,{"c":2,"d":1}],"b":1}'
canonicalHash({ a: 1, b: 2 }) === canonicalHash({ b: 2, a: 1 }); // true
sha256Hex('abc'); // 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
```

## Checksums

```ts
function luhnValid(value: string): boolean;
function ibanValid(value: string): boolean;
function gtinValid(value: string): boolean; // GTIN-8, -12, -13, -14
function isbn10Valid(value: string): boolean;
function isbn13Valid(value: string): boolean;
function checksumValid(algorithm: ChecksumAlgorithm, value: string): boolean;
const CHECKSUM_ALGORITHMS: readonly ['luhn', 'iban', 'gtin', 'isbn10', 'isbn13', 'isbn'];
```

Each takes the value as written; spaces and hyphens are ignored, and malformed
input returns `false`. `isbn` accepts either ISBN-10 or ISBN-13.

```ts
luhnValid('4111 1111 1111 1111'); // true
ibanValid('DE89 3704 0044 0532 0130 00'); // true
checksumValid('isbn', '978-0-306-40615-7'); // true
```

## Formats and codes

```ts
const FORMAT_NAMES: readonly [
  'email',
  'date',
  'date-time',
  'uri',
  'url',
  'uuid',
  'ipv4',
  'ipv6',
  'phone-e164',
  'country-code',
  'currency-code',
];
function matchesFormat(format: FormatName, value: string): boolean;
function isFormatName(name: unknown): name is FormatName;
const COUNTRY_CODES: ReadonlySet<string>; // ISO 3166-1 alpha-2
const CURRENCY_CODES: ReadonlySet<string>; // ISO 4217
```

The formats of the `format` check. Codes are case-sensitive:
`matchesFormat('country-code', 'dz')` is `false`.

## Safe regular expressions

```ts
function compileSafeRegex(pattern: string, flags?: string): RegExp;
function safeTest(regex: RegExp, value: string): boolean | undefined;
function isSafePattern(pattern: string, flags?: string): boolean;
function checkPatternSafety(pattern: string): string | undefined;
const MAX_PATTERN_LENGTH = 500;
const MAX_REGEX_INPUT_LENGTH = 10000;
```

Patterns from rule files are screened before they are compiled: no
back-references or look-arounds, no nested variable repetition, no repeated
groups with alternatives, bounds up to 1 000. `compileSafeRegex` compiles in
Unicode mode with flags `i`, `m` and `s` only, and throws `UnsafeRegexError`.
`safeTest` returns `undefined` (not tested) for values over 10 000 characters.

```ts
compileSafeRegex('(a+)+');
// UnsafeRegexError: Rejected regular expression /(a+)+/: nested repetition (for example (a+)+) is not allowed
checkPatternSafety('(a|b)*');
// 'repetition of a group with alternatives (for example (a|b)*) is not allowed'
```

## Versions

```ts
function isSemver(version: string): boolean;
function compareSemver(a: string, b: string): number; // -1, 0 or 1
const ENGINE_NAME: '@worldcheck/core';
const ENGINE_VERSION: string;
```

`compareSemver` follows semantic version precedence, so
`compareSemver('1.0.0-rc.1', '1.0.0')` is `-1`. It throws for invalid versions.

## `@worldcheck/core/extend`

An **experimental** entry point with the building blocks the domain packages
use to define check types: `defineCheck`, `Tally`, `Params`, `DATA_CHECKS`,
`BUILTIN_CHECKS`, field-name helpers, fact-condition helpers, the expression
compiler, the CSV row parser `parseCsvRows`, `toJsonValue`, the incremental
`Sha256` class, `fingerprintRecords`, `utf8Encode` and `assessApplicability`.
It can change in a minor release; pin the core version if you use it. See
[API stability](../guide/api-stability.md#experimental).
