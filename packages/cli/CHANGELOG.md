# @worldcheck/cli

## 1.0.0-rc.2

### Patch Changes

- Complete, self-contained README for the npm page: install, a runnable quick start, features and options, and the full public API. No code changes.
- Updated dependencies: `@worldcheck/core` 1.0.0-rc.2 and the other WorldCheck packages.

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
  - @worldcheck/quality@1.0.0-rc.3
  - @worldcheck/privacy@1.0.0-rc.2
  - @worldcheck/integrity@1.0.0-rc.1
  - @worldcheck/packs@1.0.0-rc.1
  - @worldcheck/report@1.0.0-rc.1

## 0.1.0-alpha.0

### Minor Changes

- New packages. `@worldcheck/cli` adds the `worldcheck` command (init, validate, check by domain, evaluate by jurisdiction, report, verify, rules) with CI exit codes and a `worldcheck.config.json` file. `@worldcheck/report` adds self-contained HTML reports and chained audit records that prove a report was not changed (not that its input is true).

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @worldcheck/report@0.1.0-alpha.0
  - @worldcheck/quality@0.1.0-alpha.2
