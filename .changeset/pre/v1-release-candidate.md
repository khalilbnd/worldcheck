---
'@worldcheck/core': major
'@worldcheck/quality': major
'@worldcheck/privacy': major
'@worldcheck/integrity': major
'@worldcheck/packs': major
'@worldcheck/report': major
'@worldcheck/cli': major
---

First release candidate for 1.0.0. The stable API is listed in the API stability guide.

- Breaking: the building blocks for writing check types (`defineCheck`, `Tally`, `Params`, `DATA_CHECKS`, `BUILTIN_CHECKS`, fact-condition and field-name helpers, the expression compiler, `parseCsvRows`, `toJsonValue`, `Sha256`, `fingerprintRecords`, `utf8Encode`, `assessApplicability`) moved from `@worldcheck/core` to the experimental `@worldcheck/core/extend` entry point. `@worldcheck/quality` no longer re-exports `nameTokens`.
- Breaking: `RuleExecutionContext` has a new `checkTime()` method, and `nameTokens` returns a frozen array.
- Time limits now apply to built-in rules: they check `checkTime()` as they loop over records, so a slow rule stops with `not_assessed` and reason `timeout`. Before, a synchronous rule could run past its limit.
- JSON parse errors no longer quote the input, which could hold personal data, in messages and logs.
- CLI: `packPins` in the config locks rule packs to a version and digest; `worldcheck rules` prints them. New `--timeout` flag and `ruleTimeoutMs` key; the CLI default is now one minute per rule.
- Faster: field-name matching is cached, which halves evaluation time on large files (about 27,000 records per second for a full check).
