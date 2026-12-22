---
description: The WorldCheck packages, their entry points and what each exports, with links to the full reference for each.
---

# API reference

WorldCheck is seven packages. Every library ships ES modules and CommonJS
with TypeScript declarations, and none of them needs Node.js except where
noted. Install only the ones you use.

| Package                                   | What it gives you                                                                            | Depends on                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------- |
| [`@worldcheck/core`](./core.md)           | The engine, rule model, declarative checks, CSV and JSON input, reports, hashing and masking | nothing                       |
| [`@worldcheck/quality`](./quality.md)     | 19 data quality rules and the `json-schema` check type                                       | core, `@cfworker/json-schema` |
| [`@worldcheck/privacy`](./privacy.md)     | Personal data detection, masking, pseudonymization and 6 privacy rules                       | core                          |
| [`@worldcheck/integrity`](./integrity.md) | 6 integrity rules: references, check digits, duplicates, totals, dates, fingerprints         | core                          |
| [`@worldcheck/packs`](./packs.md)         | The rule pack loader and 4 draft jurisdiction packs                                          | core                          |
| [`@worldcheck/report`](./report.md)       | Self-contained HTML reports and chained audit records                                        | core                          |
| [`@worldcheck/cli`](./cli.md)             | The `worldcheck` command (Node.js, ES modules only)                                          | all of the above              |

## Entry points

| Import                       | Contents                                                               |
| ---------------------------- | ---------------------------------------------------------------------- |
| `@worldcheck/core`           | The stable public API                                                  |
| `@worldcheck/core/extend`    | Helpers for writing rule packages, such as name matching; experimental |
| `@worldcheck/core/schemas/*` | JSON Schemas for rules, contexts and reports                           |
| `@worldcheck/packs/node`     | `loadPackDirectory`, which reads a pack from disk; Node.js only        |

## Shared types

Every package works with the same few types from `@worldcheck/core`:

- [`Dataset`](./types.md#dataset): named records read from CSV or JSON.
- [`EvaluationContext`](./types.md#evaluationcontext): jurisdictions, facts and pins for one run.
- [`DeclarativeRule`](./types.md#declarativerule) and [`CodeRule`](./types.md#coderule): the two kinds of rule.
- [`EvaluationReport`](./types.md#evaluationreport) and [`Finding`](./types.md#finding): what a run produces.

Errors thrown by every package are listed on [Errors](./errors.md).

## Putting the packages together

The domain packages each add rules to one engine, and return it so calls
chain:

```ts
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';
import { registerPrivacy } from '@worldcheck/privacy';
import { registerIntegrity } from '@worldcheck/integrity';
import { formatReportHtml } from '@worldcheck/report';

const engine = registerIntegrity(registerPrivacy(registerQuality(new Engine())));
const customers = await csvDataset('customers', csvText);
const report = await engine.evaluate({ datasets: [customers] });

console.log(formatReport(report)); // text
const html = formatReportHtml(report); // one HTML file
```

## Stability

Everything exported is stable under semantic versioning from 1.0.0, except
what is marked **experimental** on these pages and with `@experimental` in the
type declarations. Experimental exports may change in a minor release. Report
JSON, rule JSON and the pack format are versioned separately. See
[API stability](../guide/api-stability.md).
