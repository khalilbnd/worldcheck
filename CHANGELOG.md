# Changelog

All notable changes to WorldCheck, across its packages. Each package also has its own `CHANGELOG.md`, written by [Changesets](https://github.com/changesets/changesets). Versions follow [semantic versioning](https://semver.org); see [API stability](docs/guide/api-stability.md) for what that covers.

## 1.0.0-rc.2

Second release candidate. Documentation only: no code changes.

- Every package has a complete, self-contained README for its npm page: install, a runnable quick start, its rules or features, options and its full public API.
- The library guide's declarative rule example no longer nests check parameters under `params`, which the engine rejects.

## 1.0.0-rc.1 (published 2026-12-22)

First release candidate for 1.0.0, published on npm under the `next` tag.

### Breaking

- The building blocks for writing check types moved to the experimental `@worldcheck/core/extend` entry point: `defineCheck`, `Tally`, `Params`, `DATA_CHECKS`, `BUILTIN_CHECKS`, the fact-condition and field-name helpers, the expression compiler, `parseCsvRows`, `toJsonValue`, `Sha256`, `fingerprintRecords`, `utf8Encode` and `assessApplicability`. The root entry point is the stable API.
- `RuleExecutionContext` has a new `checkTime()` method. `nameTokens` returns a frozen array. `@worldcheck/quality` no longer re-exports `nameTokens`.
- Rule packs require engine `>=1.0.0-rc.1 <2.0.0`.

### Security

- JSON parse errors no longer quote the input. V8's message included the text around the error, which could be personal data, and it reached stderr and CI logs.
- Time limits now apply to built-in rules, which check them as they loop over records. Before, a synchronous rule could run past its limit.
- `worldcheck verify` reads audit logs with the safe JSON parser.
- The documentation site's development dependencies no longer have known advisories (Vite 5 replaced by 6.4.6).
- New CI checks: a scan of the built packages for eval, network and process code; a license check; package size budgets; a browser bundle smoke test; an audit of all dependencies, not only runtime ones.

### Added

- `packPins` in `worldcheck.config.json` locks rule packs to a version and digest. `worldcheck rules` prints both.
- `--timeout` and `ruleTimeoutMs` set the time limit per rule. The CLI default is one minute.
- Benchmarks on 100,000 and 1,000,000 rows (`scripts/bench.mjs`), with performance budgets checked in CI.
- A property test that random input values never appear in JSON or text reports.
- Threat model in `SECURITY.md`, a security review, API stability guide, CONTRIBUTING, GOVERNANCE, ROADMAP and RELEASING guides, issue and pull request templates, CODEOWNERS, Dependabot, and a release workflow that publishes with npm provenance.

### Changed

- About twice as fast on large files: field-name matching and field lists are cached. A full check runs at about 27,000 records per second.

## 0.1.0-alpha (never published)

Built in five phases before the release candidate:

1. **Foundation:** the core contracts (rule, context, finding, report) with JSON Schemas, a rule registry, and an evaluator with dependencies, concurrency, error isolation, time limits and five outcomes.
2. **Data quality:** JSON and streaming CSV input, field paths, declarative rules (required, type, format, range, enum, unique, expression, record count), JSON Schema validation, and 19 quality rules.
3. **Privacy and integrity:** personal-data detection with confidence scores, classification, masking and pseudonymization; duplicates, referential integrity, checksums, canonical hashing and dataset fingerprints; an evidence model.
4. **Rule packs:** a pack specification with a validating, hash-checking loader; draft GDPR and Algeria Law 18-07 packs with cited sources; California and Brazil skeletons.
5. **CLI, reports and docs:** the `worldcheck` command, JSON and self-contained HTML reports, chained audit records, a documentation site and three examples.
