# @worldcheck/quality

## 1.0.0-rc.2

### Patch Changes

- Complete, self-contained README for the npm page: install, a runnable quick start, rules and options, and the full public API. No code changes.
- Updated dependencies: `@worldcheck/core` 1.0.0-rc.2.

## 1.0.0-rc.1

### Major Changes

- First release candidate for 1.0.0. The stable API is listed in the API stability guide.

  - Breaking: the building blocks for writing check types (`defineCheck`, `Tally`, `Params`, `DATA_CHECKS`, `BUILTIN_CHECKS`, fact-condition and field-name helpers, the expression compiler, `parseCsvRows`, `toJsonValue`, `Sha256`, `fingerprintRecords`, `utf8Encode`, `assessApplicability`) moved from `@worldcheck/core` to the experimental `@worldcheck/core/extend` entry point. `@worldcheck/quality` no longer re-exports `nameTokens`.
  - Breaking: `RuleExecutionContext` has a new `checkTime()` method, and `nameTokens` returns a frozen array.
  - Time limits now apply to built-in rules: they check `checkTime()` as they loop over records, so a slow rule stops with `not_assessed` and reason `timeout`. Before, a synchronous rule could run past its limit.
  - JSON parse errors no longer quote the input, which could hold personal data, in messages and logs.
  - CLI: `packPins` in the config locks rule packs to a version and digest; `worldcheck rules` prints them. New `--timeout` flag and `ruleTimeoutMs` key; the CLI default is now one minute per rule.
  - Faster: field-name matching is cached, which halves evaluation time on large files (about 27,000 records per second for a full check).

### Patch Changes

- Updated dependencies
  - @worldcheck/core@1.0.0-rc.3

## 0.1.0-alpha.2

### Patch Changes

- `quality.ids.unique` also checks a field named after its dataset, such as `customer_id` in `customers`. A field named after another dataset (`customer_id` in `orders`) is a reference and may still repeat.

## 0.1.0-alpha.1

### Patch Changes

- Privacy and integrity: pure-TypeScript SHA-256 and HMAC, canonical hashes and dataset fingerprints in every report (`inputs`), checksum algorithms (Luhn, IBAN, GTIN, ISBN), `reference` and `checksum` check types, and an evidence model with category, confidence and related locations. New `@worldcheck/privacy` (personal data detection with confidence scores, classification, masking, keyed pseudonymization, 6 rules) and `@worldcheck/integrity` (6 rules). Field-name helpers moved from quality into core.
- Updated dependencies
  - @worldcheck/core@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- Data quality: JSON and streaming CSV input, stable field paths, declarative checks (required, type, format, range, enum, unique, expression, record-count), a safe expression language, regex safety screening, value masking and a readable text report. New `@worldcheck/quality` package with 19 heuristic rules and a `json-schema` check type.

### Patch Changes

- Updated dependencies
  - @worldcheck/core@0.1.0-alpha.0
