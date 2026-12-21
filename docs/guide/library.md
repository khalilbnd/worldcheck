# Library API

Everything the command line does is available from code. The packages:

| Package                 | What it holds                                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@worldcheck/core`      | The engine, rule contracts, JSON and CSV input, declarative checks, masking, hashing and the text report. No dependencies; runs in Node and browsers. |
| `@worldcheck/quality`   | 19 data quality rules and the `json-schema` check type.                                                                                               |
| `@worldcheck/privacy`   | Personal data detection, masking, pseudonymization and privacy rules.                                                                                 |
| `@worldcheck/integrity` | Referential integrity, checksums, near-duplicates and fingerprint rules.                                                                              |
| `@worldcheck/packs`     | The rule-pack loader and the built-in jurisdiction packs.                                                                                             |
| `@worldcheck/report`    | The HTML report and audit records.                                                                                                                    |
| `@worldcheck/cli`       | The `worldcheck` command.                                                                                                                             |

## A complete run

```ts
import { createReadStream } from 'node:fs';
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';
import { registerPrivacy } from '@worldcheck/privacy';
import { formatReportHtml } from '@worldcheck/report';

const customers = await csvDataset('customers', createReadStream('customers.csv'));

const engine = new Engine();
registerQuality(engine);
registerPrivacy(engine);

const report = await engine.evaluate(
  { datasets: [customers] },
  { facts: { privacy: { retentionDays: 730 } } },
);

console.log(formatReport(report)); // text
const html = formatReportHtml(report); // self-contained HTML
process.exitCode = report.status === 'fail' ? 1 : 0;
```

## Your own rules

Declarative rules are data, so they can live in JSON files and be reviewed
like any other configuration:

```ts
engine.registry.register({
  id: 'acme.customers.email-required',
  version: '1.0.0',
  domain: 'quality',
  title: 'Every customer has an email address',
  severity: 'high',
  status: 'approved',
  check: { type: 'required', params: { dataset: 'customers', field: 'email' } },
});
```

Rules written in TypeScript implement `evaluate(ctx)` and return an outcome;
see [the evaluator](../architecture/evaluator.md) and
[Data quality](./data-quality.md#declarative-rules) for both kinds.

## Jurisdiction packs

```ts
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';

const gdpr = loadBuiltinPack('gdpr'); // validated and hash-checked
registerPack(engine, gdpr);

const report = await engine.evaluate(
  { datasets: [customers] },
  withPackPins({ jurisdictions: ['EU'], facts }, [gdpr]),
  { tags: ['pack:gdpr'], includeDraft: true },
);
```

## Reproducibility

Pass a fixed clock to get byte-identical reports:

```ts
const engine = new Engine({ clock: () => new Date('2026-12-21T09:00:00Z') });
```

The JSON Schemas for rules, contexts, findings and reports are in
[`packages/core/schemas`](../../packages/core/schemas/).
