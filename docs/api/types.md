---
description: The contract types of WorldCheck - rules, checks, the evaluation context, the rule execution context, findings, evidence and reports.
---

# Types

These types are the stable contract of `@worldcheck/core`. All are exported
from the package root as types. JSON Schemas for the data-only ones
(declarative rules, contexts, findings and reports) are generated from the
same source and shipped in `@worldcheck/core/schemas/`.

```ts
import type { CodeRule, EvaluationContext, EvaluationReport, Finding } from '@worldcheck/core';
```

## Outcomes and statuses

```ts
type Outcome = 'pass' | 'fail' | 'unknown' | 'not_assessed' | 'not_applicable';
type OverallStatus = 'pass' | 'fail' | 'review_required' | 'not_assessed';
type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
type LifecycleStatus = 'draft' | 'reviewed' | 'approved' | 'deprecated';
```

What each outcome and status means is on [Reading a report](../guide/reports.md).

### `ReasonCode`

```ts
type ReasonCode =
  | 'missing_context'
  | 'out_of_scope'
  | 'not_yet_effective'
  | 'no_longer_effective'
  | 'excluded_draft'
  | 'excluded_deprecated'
  | 'dependency_missing'
  | 'dependency_not_passed'
  | 'dependency_not_applicable'
  | 'dependency_excluded'
  | 'rule_error'
  | 'timeout'
  | 'invalid_result'
  | 'unsupported_check'
  | 'invalid_check';
```

Why the engine, rather than the rule, decided an outcome. Each code is
explained under [Error handling](../guide/error-handling.md#problems-that-become-findings).
New codes can come in a minor release, so code that switches on them needs a
default branch.

## Rules

### `RuleMetadata`

Shared by every rule, declarative or code.

| Field            | Type                   | Required | Meaning                                                             |
| ---------------- | ---------------------- | -------- | ------------------------------------------------------------------- |
| `id`             | `string`               | yes      | Lower-case, dot-separated, at most 128 characters                   |
| `version`        | `string`               | yes      | Semantic version of the rule                                        |
| `domain`         | `string`               | yes      | `quality`, `privacy`, `integrity` or your own (`^[a-z][a-z0-9-]*$`) |
| `title`          | `string`               | yes      | One line stating the expectation                                    |
| `severity`       | `Severity`             | yes      | How serious a failure is                                            |
| `status`         | `LifecycleStatus`      | yes      | Drafts and deprecated rules are excluded by default                 |
| `description`    | `string`               |          | What the rule checks                                                |
| `applicability`  | `Applicability`        |          | `jurisdictions`, `industries`, `purposes` it applies to             |
| `effectiveFrom`  | `IsoDate`              |          | First day it applies, inclusive                                     |
| `effectiveUntil` | `IsoDate`              |          | Last day it applies, inclusive                                      |
| `references`     | `Reference[]`          |          | Sources: `{ source, citation?, title?, url? }`                      |
| `remediation`    | `string`               |          | How to fix a failure                                                |
| `requires`       | `{ facts?: string[] }` |          | Facts that must be supplied; otherwise `unknown`                    |
| `dependsOn`      | `string[]`             |          | Rules that must pass first                                          |
| `timeoutMs`      | `number`               |          | Time limit, 1 to 600 000                                            |
| `tags`           | `string[]`             |          | Free labels; packs add `pack:<id>`                                  |
| `replacedBy`     | `string[]`             |          | For deprecated rules: the replacements                              |

An `applicability` list the context cannot answer makes the rule `unknown`,
never `pass`.

### `DeclarativeRule`

```ts
interface DeclarativeRule extends RuleMetadata {
  check: DeclarativeCheck;
}

interface DeclarativeCheck {
  type: string; // for example 'required' or 'json-schema'
  [parameter: string]: JsonValue;
}
```

A rule expressed as data, safe to load from files you did not write. The check
parameters sit next to `type`. Every check type and its parameters is listed
under [declarative rules](../guide/data-quality.md#declarative-rules).

### `CodeRule`

```ts
interface CodeRule extends RuleMetadata {
  evaluate: (ctx: RuleExecutionContext) => RuleResult | Promise<RuleResult>;
}

type Rule = DeclarativeRule | CodeRule; // `check` or `evaluate`, never both
```

A rule implemented in TypeScript. Only load these from packages you trust.

```ts
import { maskString, type CodeRule } from '@worldcheck/core';

const noTestEmails: CodeRule = {
  id: 'acme.customers.no-test-emails',
  version: '1.0.0',
  domain: 'quality',
  title: 'No test email addresses',
  severity: 'low',
  status: 'approved',
  evaluate(ctx) {
    const customers = ctx.dataset('customers');
    if (customers === undefined) return { outcome: 'not_applicable' };
    const evidence = [];
    for (const [record, row] of customers.records.entries()) {
      if (record % 4096 === 0) ctx.checkTime();
      const email = row['email'];
      if (typeof email === 'string' && email.endsWith('@test.invalid')) {
        evidence.push({
          dataset: 'customers',
          record,
          path: 'email',
          maskedValue: maskString(email),
        });
      }
    }
    return evidence.length === 0
      ? { outcome: 'pass' }
      : { outcome: 'fail', message: `${evidence.length} test address(es) found.`, evidence };
  },
};

engine.registry.register(noTestEmails);
```

### `RuleExecutionContext`

What a rule sees while it runs.

| Member             | Type                              | Meaning                                                      |
| ------------------ | --------------------------------- | ------------------------------------------------------------ |
| `rule`             | `RuleMetadata`                    | The rule being run                                           |
| `context`          | `EvaluationContext`               | A frozen copy of the run's context                           |
| `datasets`         | `Dataset[]`                       | All input datasets                                           |
| `asOf`             | `IsoDate`                         | Reference date of the run                                    |
| `signal`           | `AbortSignalLike`                 | Aborted when the rule times out                              |
| `checkTime()`      | `() => void`                      | Throws once the time limit is used up; call it in long loops |
| `dataset(name)`    | `(name) => Dataset \| undefined`  | A dataset by name                                            |
| `fact(key)`        | `(key) => JsonValue \| undefined` | A fact, or `undefined` if absent or `null`                   |
| `requireFact(key)` | `(key) => JsonValue`              | A fact, or stops the rule with `unknown` naming the fact     |
| `dependency(id)`   | `(id) => Outcome \| undefined`    | Outcome of a declared prerequisite                           |

### `RuleResult`

```ts
interface RuleResult {
  outcome: Outcome;
  message?: string;
  evidence?: EvidenceInput[];
  missingFacts?: string[]; // with outcome 'unknown'
}

interface EvidenceInput {
  dataset?: string;
  record?: number; // zero-based
  path?: string; // for example 'items[2].price'
  maskedValue?: string; // never the raw value
  note?: string;
  category?: string; // for example 'pii.email' or 'integrity.orphan'
  confidence?: number; // 0 to 1, for heuristic detections
  related?: { dataset?: string; record?: number; path?: string }[]; // at most 10
}
```

The engine checks every result. Anything that is not a valid result becomes
`not_assessed` with reason `invalid_result`; only the fields above are kept,
text is length-limited, and at most `maxEvidencePerFinding` items are kept.

### `CheckHandler`

```ts
type CheckHandler = (
  check: Readonly<DeclarativeCheck>,
  ctx: RuleExecutionContext,
) => RuleResult | Promise<RuleResult>;
```

The implementation of a declarative check type, registered with
`engine.registerCheckType(type, handler)`.

## Input and context

### `Dataset`

```ts
interface Dataset {
  name: string;
  records: readonly DataRecord[]; // DataRecord = Readonly<JsonObject>
  source?: {
    format: string; // 'csv', 'json', ...
    fields?: readonly string[]; // CSV header, in order
    issues?: readonly InputIssue[]; // problems tolerated while reading
  };
}

interface InputIssue {
  code: string; // for example 'ragged_row'
  message: string;
  line?: number; // 1-based
  record?: number; // 0-based
}
```

### `EvaluationInput`

```ts
interface EvaluationInput {
  datasets?: readonly Dataset[]; // names must be unique
}
```

### `EvaluationContext`

```ts
interface EvaluationContext {
  jurisdictions?: string[]; // for example ['EU'] or ['DZ']
  industry?: string;
  purpose?: string;
  facts?: JsonObject; // addressed with dot-separated keys
  asOf?: IsoDate; // default: the clock's date in UTC
  pins?: VersionPins;
}

interface VersionPins {
  engine?: string; // exact engine version, or the run is refused
  rules?: Record<string, string>; // exact rule versions, by rule id
  rulesets?: Record<string, string>; // rule pack versions, recorded in the report
}
```

The context is validated and deep-copied before use. Unknown properties,
malformed dates, non-JSON values and the keys `__proto__`, `constructor` and
`prototype` are rejected with `ContextValidationError`.

## Findings and reports

### `Finding`

| Field             | Type                                    | Meaning                                         |
| ----------------- | --------------------------------------- | ----------------------------------------------- |
| `ruleId`          | `string`                                | The rule                                        |
| `ruleVersion`     | `string`                                | The exact version that ran                      |
| `domain`          | `string`                                |                                                 |
| `title`           | `string`                                |                                                 |
| `severity`        | `Severity`                              |                                                 |
| `lifecycle`       | `LifecycleStatus`                       | The rule's status, such as `draft`              |
| `outcome`         | `Outcome`                               |                                                 |
| `message`         | `string`                                | What was found                                  |
| `reason`          | `{ code: ReasonCode; detail?: string }` | When the engine decided the outcome             |
| `missingFacts`    | `string[]`                              | Facts that were needed and not supplied         |
| `evidence`        | `Evidence[]`                            | `EvidenceInput` plus a stable `id`              |
| `evidenceOmitted` | `number`                                | Evidence items dropped by the per-finding limit |
| `references`      | `Reference[]`                           | Sources                                         |
| `remediation`     | `string`                                | How to fix it                                   |

### `EvaluationReport`

```ts
interface EvaluationReport {
  schemaVersion: '1.0';
  engine: { name: string; version: string };
  generatedAt: string; // ISO time, from the clock
  asOf: IsoDate;
  context: {
    jurisdictions?: string[];
    industry?: string;
    purpose?: string;
    factsProvided: string[]; // keys only, sorted; never values
  };
  rulesets: Record<string, string>; // rule pack versions
  status: OverallStatus;
  statusExplanation: string;
  summary: {
    total: number;
    outcomes: OutcomeCounts; // { pass, fail, unknown, not_assessed, not_applicable }
    failuresBySeverity: SeverityCounts; // { info, low, medium, high, critical }
  };
  inputs: { dataset: string; format?: string; records: number; fingerprint?: string }[];
  findings: Finding[]; // one per rule, sorted by domain, rule id and version
  disclaimer: string;
}
```

Readers must ignore fields they do not know: new optional fields can come in a
minor release.
