---
description: What WorldCheck is, what it checks, the principles it keeps and the packages it is made of.
---

# Introduction

WorldCheck is an open-source TypeScript engine that evaluates data against
quality, integrity, privacy and jurisdiction-specific rules, and produces
explainable, reproducible reports. You can run it as a command line tool on
CSV, TSV and JSON files, or use it as a library from code.

::: warning Not legal advice
WorldCheck results are technical and policy evaluations of the data and facts
supplied. They are not legal advice, not a legal compliance determination and
not a certification. "WorldCheck" is a working title; see
[ADR-005](../adr/005-name.md).
:::

## What it does

You give WorldCheck one or more datasets and, when rules need them, facts about
your organization that the data cannot show, such as how long you keep
records. It runs the selected rules and writes one report that says, for every
rule, what happened and why.

```sh
npx worldcheck check customers.csv
```

```text
WorldCheck report: FAIL
...
31 rules: 12 passed, 6 failed, 3 unknown, 0 not assessed, 10 not applicable
```

The [quick start](./getting-started.md) walks through this report line by line.

## What it checks

| Area                | What you get                                                                                             | Guide                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Data quality        | 19 rules, declarative checks you write as JSON, an expression language and JSON Schema validation        | [Data quality](./data-quality.md)                               |
| Privacy             | Personal data detection with confidence scores, classification, masking, keyed pseudonyms and 6 rules    | [Privacy and integrity](./privacy-integrity.md)                 |
| Integrity           | Orphaned references, check digits, near-duplicates, line totals, date order and fingerprints, in 6 rules | [Privacy and integrity](./privacy-integrity.md#integrity-rules) |
| Jurisdiction packs  | Draft packs for the GDPR and Algeria's Law 18-07; skeletons for California (CCPA) and Brazil (LGPD)      | [Rule packs](./rule-packs.md)                                   |
| Reports and records | Text, JSON and self-contained HTML reports; chained audit records that show a report was not changed     | [Reading a report](./reports.md), [Audit records](./audit.md)   |

## Principles

These hold for every rule and every release. The
[contributing guide](../project/contributing.md) lists them as rules that
every change keeps.

- **Honest results.** Every rule result is <Outcome>pass</Outcome>,
  <Outcome>fail</Outcome>, <Outcome>unknown</Outcome>,
  <Outcome>not_assessed</Outcome> or <Outcome>not_applicable</Outcome>.
  Missing context gives `unknown`, never `pass`.
- **Reproducible.** The same input with the same rule and engine versions gives
  the same report, apart from the timestamp.
- **Private by default.** Reports contain field paths and masked values, never
  raw sensitive values. There is no telemetry and there are no network calls.
- **Small core.** `@worldcheck/core` has no runtime dependencies and avoids
  Node.js-only APIs, so it also runs in browsers.

## Packages

WorldCheck is a set of packages. Install only the command line tool, or pick
the libraries you need.

| Package                 | What it holds                                                                     |
| ----------------------- | --------------------------------------------------------------------------------- |
| `@worldcheck/cli`       | The `worldcheck` command. Brings in all the packages below.                       |
| `@worldcheck/core`      | The engine, rule contracts, JSON and CSV input, declarative checks, text reports. |
| `@worldcheck/quality`   | Data quality rules and the `json-schema` check type.                              |
| `@worldcheck/privacy`   | Personal data detection, masking, pseudonymization and privacy rules.             |
| `@worldcheck/integrity` | Referential integrity, checksum, near-duplicate and fingerprint rules.            |
| `@worldcheck/packs`     | The rule pack loader and the built-in jurisdiction packs.                         |
| `@worldcheck/report`    | The HTML report and audit records.                                                |

How they fit together is on the [Architecture](./architecture.md) page.

## Status

The packages are at release candidate stage (`1.0.0-rc`), published on npm
under the `next` tag. From 1.0.0 they follow semantic versioning; what that
covers is set out in [API stability](./api-stability.md). The jurisdiction
packs are **drafts**: no qualified lawyer has reviewed them yet, so they run
only when you ask for drafts.

## Where to go next

- [Installation](./installation.md): requirements and how to install.
- [Quick start](./getting-started.md): a first report in about ten minutes.
- [Concepts](./concepts.md): datasets, rules, context, findings and reports.
