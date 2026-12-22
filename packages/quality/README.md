# @worldcheck/quality

Data quality rules for [WorldCheck](https://www.npmjs.com/package/@worldcheck/core): 19 ready-made rules for missing values, duplicates, placeholders and malformed emails, dates, phone numbers, codes, URLs and amounts. Also the `json-schema` check type, for validating records against a JSON Schema.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Install

```sh
npm install @worldcheck/core@next @worldcheck/quality@next
```

## Quick start

```ts
import { createReadStream } from 'node:fs';
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';

const customers = await csvDataset('customers', createReadStream('customers.csv'));
const engine = registerQuality(new Engine());
const report = await engine.evaluate({ datasets: [customers] });
console.log(formatReport(report));
```

The rules find fields by name. `quality.email.format` checks fields called `email` or `contact_email`, for example. A rule with no matching field reports `not_applicable`. Reports show field paths and masked values, never raw values.

## Rules

| Rule                                    | Severity | Checks that                                                |
| --------------------------------------- | -------- | ---------------------------------------------------------- |
| `quality.input.parse-issues`            | medium   | Input was read without problems                            |
| `quality.dataset.not-empty`             | high     | Datasets are not empty                                     |
| `quality.fields.missing-values`         | medium   | Fields are mostly filled in                                |
| `quality.fields.empty`                  | low      | No field is empty in every record                          |
| `quality.records.duplicates`            | medium   | No exact duplicate records                                 |
| `quality.records.blank`                 | medium   | No blank records                                           |
| `quality.fields.mixed-types`            | medium   | Each field holds one type of value                         |
| `quality.values.surrounding-whitespace` | low      | Text has no leading or trailing spaces                     |
| `quality.values.control-characters`     | medium   | Text has no control or invisible characters                |
| `quality.values.placeholders`           | low      | No placeholder values, such as `N/A`, `null`, `-` or `TBD` |
| `quality.ids.unique`                    | high     | Identifiers are unique                                     |
| `quality.email.format`                  | medium   | Email addresses are well formed                            |
| `quality.dates.format`                  | low      | Dates use ISO 8601                                         |
| `quality.dates.plausible-birth-dates`   | medium   | Birth dates are plausible                                  |
| `quality.phone.format`                  | low      | Phone numbers are plausible                                |
| `quality.country.codes`                 | low      | Country codes are ISO 3166-1 alpha-2                       |
| `quality.currency.codes`                | low      | Currency codes are ISO 4217                                |
| `quality.url.format`                    | low      | Web addresses are well formed                              |
| `quality.amounts.numeric`               | medium   | Amounts and counts are plain numbers                       |

All 19 are heuristics with status `approved`. They make no legal claims.

## Options

```ts
registerQuality(engine, {
  missingValueThreshold: 0.2, // quality.fields.missing-values fails above 20% missing
});
```

To run only some rules, select them when evaluating:

```ts
await engine.evaluate(
  { datasets },
  {},
  { ruleIds: ['quality.email.format', 'quality.ids.unique'] },
);
```

## The `json-schema` check

`registerQuality` also adds a `json-schema` check type, which validates each record against a JSON Schema (draft 4, 7, 2019-09 or 2020-12; set `draft`, default `2020-12`):

```ts
engine.registry.register({
  id: 'acme.orders.schema',
  version: '1.0.0',
  domain: 'quality',
  title: 'Orders match the order schema',
  severity: 'high',
  status: 'approved',
  check: {
    type: 'json-schema',
    dataset: 'orders',
    schema: {
      type: 'object',
      required: ['id', 'total'],
      properties: { id: { type: 'string' }, total: { type: 'number', minimum: 0 } },
    },
  },
});
```

Validation uses [`@cfworker/json-schema`](https://www.npmjs.com/package/@cfworker/json-schema), which interprets schemas instead of generating code. Schemas are screened first: remote `$ref`s and unsafe `pattern`s are refused.

## API

- `registerQuality(engine, options?)`: registers the rules and the `json-schema` check type; returns the engine.
- `qualityRules(options?)`: the rules as an array, to register yourself.
- `QUALITY_RULE_IDS`, `QUALITY_RULES_VERSION`.
- `jsonSchemaCheck`: the check handler. `screenSchema(schema)`: returns the problems found in a schema.

## License

Apache-2.0
