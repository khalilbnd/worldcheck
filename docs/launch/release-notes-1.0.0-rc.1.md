# WorldCheck 1.0.0-rc.1

The first release candidate of WorldCheck: an open-source engine that checks JSON and CSV data against data quality, privacy, integrity and jurisdiction-specific rules, and explains every result.

```sh
npm install --save-dev @worldcheck/cli@next
npx worldcheck check customers.csv
```

> **Not legal advice.** WorldCheck reports technical and policy evaluations of data against rules. A `pass` does not mean you comply with any law. The jurisdiction packs are drafts that no lawyer has reviewed yet.

## What's in it

- **31 built-in rules** for data quality (formats, missing values, duplicates, placeholders), privacy (personal data in unexpected places, unmasked payment cards, undeclared fields) and integrity (orphaned references, check digits, line totals, date order).
- **Rule packs** for the GDPR and Algeria Law 18-07, with every rule citing its article, plus skeleton packs for California (CCPA) and Brazil (LGPD). All are **draft** and run only with `--include-draft`.
- **Five honest outcomes:** `pass`, `fail`, `unknown`, `not_assessed`, `not_applicable`. Missing context gives `unknown`, never `pass`.
- **Reports without raw values:** JSON and a self-contained HTML report show field paths and masked values only.
- **Reproducible:** the same input, rules and versions give a byte-identical report. Audit records chain report hashes, versions and input fingerprints.
- **Safe with untrusted input:** no eval, no network, no telemetry; size, depth and time limits; screened regular expressions.
- **Runs anywhere JavaScript runs:** the library packages have no Node-only code and bundle for the browser; the CLI needs Node.js 22.12 or later.

## Since the alphas

- Time limits now apply inside built-in rules, and JSON parse errors no longer quote input text.
- `packPins` locks rule packs to a version and digest.
- About twice as fast on large files: 1,000,000 rows in about 37 seconds on a desktop CPU ([benchmarks](../guide/benchmarks.md)).
- The stable API is defined ([API stability](../guide/api-stability.md)); helpers for writing check types moved to `@worldcheck/core/extend`.

See the [changelog](../../CHANGELOG.md) for the full list, including breaking changes.

## Help wanted

- **Legal review** of the GDPR and Algeria packs by people who know those laws. See [GOVERNANCE.md](../../GOVERNANCE.md#rule-packs).
- **First rules:** ten issues labelled `good first rule` are ready.
- **Feedback** on the release candidate before 1.0.0.
