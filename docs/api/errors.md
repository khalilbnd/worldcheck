---
description: The error classes WorldCheck throws, their codes and properties.
---

# Errors

Errors are thrown only for problems with your setup: options, rules, context,
pins and input. Problems inside a rule become findings instead. How to tell
them apart and handle both is in [Error handling](../guide/error-handling.md).

```ts
import { InputError, RuleValidationError, WorldCheckError } from '@worldcheck/core';
```

## `WorldCheckError`

```ts
class WorldCheckError extends Error {
  readonly code: string;
}
```

The base class of every error in `@worldcheck/core`. `code` is stable and
machine-readable; `message` is for people. Thrown directly with these codes:

| `code`                 | Thrown when                                                       |
| ---------------------- | ----------------------------------------------------------------- |
| `invalid_option`       | An `Engine` option is not a positive integer or is too large      |
| `invalid_check_type`   | `registerCheckType` got a bad type name or a non-function handler |
| `duplicate_check_type` | The check type is already registered                              |
| `invalid_input`        | `evaluate` got malformed datasets or two with the same name       |
| `invalid_clock`        | The injected clock returned an invalid date                       |

## Subclasses

| Class                    | `code`             | Extra properties                                           | Thrown when                                                                        |
| ------------------------ | ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `RuleValidationError`    | `invalid_rule`     | `ruleId: string \| undefined`, `issues: ValidationIssue[]` | A rule definition is malformed                                                     |
| `ContextValidationError` | `invalid_context`  | `issues: ValidationIssue[]`                                | The evaluation context is malformed                                                |
| `DuplicateRuleError`     | `duplicate_rule`   |                                                            | The same rule id and version is registered twice                                   |
| `DependencyCycleError`   | `dependency_cycle` | `cycle: string[]`                                          | `dependsOn` would create a cycle                                                   |
| `VersionPinError`        | `version_pin`      |                                                            | A pinned engine or rule version cannot be satisfied                                |
| `InputError`             | `invalid_input`    | `line: number \| undefined`                                | JSON or CSV input cannot be read, or exceeds a limit                               |
| `SelectorError`          | `invalid_selector` |                                                            | A field path cannot be parsed                                                      |
| `UnsafeRegexError`       | `unsafe_regex`     | `pattern: string`                                          | A pattern is invalid or fails the safety screen                                    |
| `MissingFactError`       | `missing_fact`     | `fact: string`                                             | Thrown by `ctx.requireFact()` inside a rule; the engine turns it into `unknown`    |
| `RuleTimeoutError`       | `timeout`          |                                                            | Thrown by `ctx.checkTime()` inside a rule; the engine turns it into `not_assessed` |

```ts
interface ValidationIssue {
  path: string; // for example 'check.field' or 'facts.privacy'
  message: string;
}
```

`RuleValidationError` and `ContextValidationError` list every problem found,
not only the first, so one run shows everything to fix:

```ts
try {
  validateRule(JSON.parse(text));
} catch (error) {
  if (error instanceof RuleValidationError) {
    for (const { path, message } of error.issues) console.error(`${path}: ${message}`);
  }
}
```

## Errors from other packages

| Package               | Error        | Properties                                          | Thrown when                                                       |
| --------------------- | ------------ | --------------------------------------------------- | ----------------------------------------------------------------- |
| `@worldcheck/packs`   | `PackError`  | `packId: string \| undefined`, `problems: string[]` | A rule pack fails validation, its hashes or its pins              |
| `@worldcheck/packs`   | `RangeError` |                                                     | `loadBuiltinPack` got an id that is not a built-in pack           |
| `@worldcheck/privacy` | `RangeError` |                                                     | A pseudonymization key is shorter than 16 characters              |
| `@worldcheck/cli`     | `UsageError` |                                                     | A command, flag, config file or input file is wrong (exit code 2) |

`PackError` extends `Error`, not `WorldCheckError`.
