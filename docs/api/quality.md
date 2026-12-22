---
description: Reference for @worldcheck/quality - registerQuality, the 19 quality rules, the json-schema check type and schema screening.
---

# @worldcheck/quality

Nineteen heuristic data quality rules and the `json-schema` declarative check
type. Depends on `@worldcheck/core` and one third-party package, the
interpreting JSON Schema validator `@cfworker/json-schema`.

```ts
import { Engine } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';

const engine = registerQuality(new Engine(), { missingValueThreshold: 0.2 });
```

What every rule checks is listed in the [Data quality](../guide/data-quality.md#worldcheck-quality)
guide.

## `registerQuality()`

```ts
function registerQuality(engine: Engine, options?: QualityOptions): Engine;

interface QualityOptions {
  /** Share of records (0 to 1) that may lack a value in a field. Default 0.2. */
  missingValueThreshold?: number;
}
```

Registers the quality rules and, unless it is already there, the
`json-schema` check type. Returns the same engine, so calls chain:
`registerIntegrity(registerPrivacy(registerQuality(new Engine())))`.

**Throws** `DuplicateRuleError` if the quality rules are already registered on
this engine.

## `qualityRules()`

```ts
function qualityRules(options?: QualityOptions): CodeRule[];
const QUALITY_RULE_IDS: readonly string[]; // 19 ids, sorted
const QUALITY_RULES_VERSION = '0.1.0';
```

The rules without registering them, for example to register a subset:

```ts
const wanted = new Set(['quality.email.format', 'quality.ids.unique']);
engine.registry.registerAll(qualityRules().filter((rule) => wanted.has(rule.id)));
```

Rules that look at a kind of field, such as email or currency, find it by
name (`email`, `customer_email`, `contactEmail`). When no such field exists,
the result is `not_applicable`.

## `jsonSchemaCheck`

```ts
const jsonSchemaCheck: CheckHandler & {
  validate(check: Readonly<DeclarativeCheck>): string[];
};
```

The handler `registerQuality` registers for the `json-schema` check type. Each
record is validated on its own, and each failing value becomes a piece of
evidence with its path and the failing keyword.

| Parameter | Type     | Meaning                                                     |
| --------- | -------- | ----------------------------------------------------------- |
| `dataset` | `string` | Dataset to check; all datasets when absent                  |
| `schema`  | `object` | The JSON Schema each record must match                      |
| `draft`   | `string` | `"4"`, `"7"`, `"2019-09"` or `"2020-12"` (default), as text |

```json
{
  "id": "acme.customers.schema",
  "version": "1.0.0",
  "domain": "quality",
  "title": "Customers match the schema",
  "severity": "high",
  "status": "approved",
  "check": {
    "type": "json-schema",
    "dataset": "customers",
    "schema": { "type": "object", "required": ["id"] }
  }
}
```

## `screenSchema()`

```ts
function screenSchema(schema: unknown): string[];
```

Returns the problems that make a schema unsafe to run: patterns that fail the
regular expression screen, and `$ref`, `$dynamicRef` or `$recursiveRef` that
point outside the schema, so a schema can never trigger a network fetch. The
`json-schema` check runs it first and reports `invalid_check` for any problem.

```ts
screenSchema({ properties: { a: { pattern: '(a+)+' } }, $ref: 'https://example.com/s.json' });
// [
//   'unsafe pattern at #/properties/a/pattern: nested repetition (for example (a+)+) is not allowed',
//   'only local references ("#...") are allowed; found $ref at #',
// ]
```
