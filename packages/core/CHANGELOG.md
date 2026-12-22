# @worldcheck/core

## 1.0.0-rc.2

### Patch Changes

- Complete, self-contained README for the npm page: install, a runnable quick start, features and options, and the full public API. No code changes.

## 1.0.0-rc.1

### Major Changes

- First release candidate for 1.0.0. The stable API is listed in the API stability guide.

  - Breaking: the building blocks for writing check types (`defineCheck`, `Tally`, `Params`, `DATA_CHECKS`, `BUILTIN_CHECKS`, fact-condition and field-name helpers, the expression compiler, `parseCsvRows`, `toJsonValue`, `Sha256`, `fingerprintRecords`, `utf8Encode`, `assessApplicability`) moved from `@worldcheck/core` to the experimental `@worldcheck/core/extend` entry point. `@worldcheck/quality` no longer re-exports `nameTokens`.
  - Breaking: `RuleExecutionContext` has a new `checkTime()` method, and `nameTokens` returns a frozen array.
  - Time limits now apply to built-in rules: they check `checkTime()` as they loop over records, so a slow rule stops with `not_assessed` and reason `timeout`. Before, a synchronous rule could run past its limit.
  - JSON parse errors no longer quote the input, which could hold personal data, in messages and logs.
  - CLI: `packPins` in the config locks rule packs to a version and digest; `worldcheck rules` prints them. New `--timeout` flag and `ruleTimeoutMs` key; the CLI default is now one minute per rule.
  - Faster: field-name matching is cached, which halves evaluation time on large files (about 27,000 records per second for a full check).

## 0.1.0-alpha.2

### Minor Changes

- Rule packs: `fact` check type with `when` conditions, `personal-data` check type in privacy, and the new `@worldcheck/packs` package with the pack specification 1.0, a validating loader (hash check, version and digest pins, lifecycle and reference rules), a pack test runner, a Node directory loader, and draft packs for the GDPR and Algeria Law 18-07 plus California CCPA and Brazil LGPD skeletons. Text reports warn when results come from draft rules.

## 0.1.0-alpha.1

### Minor Changes

- Privacy and integrity: pure-TypeScript SHA-256 and HMAC, canonical hashes and dataset fingerprints in every report (`inputs`), checksum algorithms (Luhn, IBAN, GTIN, ISBN), `reference` and `checksum` check types, and an evidence model with category, confidence and related locations. New `@worldcheck/privacy` (personal data detection with confidence scores, classification, masking, keyed pseudonymization, 6 rules) and `@worldcheck/integrity` (6 rules). Field-name helpers moved from quality into core.

## 0.1.0-alpha.0

### Minor Changes

- Data quality: JSON and streaming CSV input, stable field paths, declarative checks (required, type, format, range, enum, unique, expression, record-count), a safe expression language, regex safety screening, value masking and a readable text report. New `@worldcheck/quality` package with 19 heuristic rules and a `json-schema` check type.
