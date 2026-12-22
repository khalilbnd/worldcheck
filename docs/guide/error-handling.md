---
description: Which problems WorldCheck throws, which become findings, what each error and reason code means, and how to handle them in code and in CI.
---

# Error handling

WorldCheck separates two kinds of problem. **Your setup** being wrong (an
invalid rule, context, option or input file) throws an error before anything
is evaluated. **A rule** going wrong while it runs never throws: it becomes a
finding with outcome `not_assessed` and a reason code, and the rest of the run
carries on.

## Errors that are thrown

Every error the engine throws on purpose extends `WorldCheckError`, which has
a machine-readable `code` next to its `message`.

| Thrown by                                      | Error                                  | `code`                                       | When                                                          |
| ---------------------------------------------- | -------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| `new Engine(options)`                          | `WorldCheckError`                      | `invalid_option`                             | A count or time limit is not a positive integer, or too large |
| `engine.registerCheckType()`                   | `WorldCheckError`                      | `invalid_check_type`, `duplicate_check_type` | Bad type name or handler, or the type is taken                |
| `registry.register()`, `validateRule()`        | `RuleValidationError`                  | `invalid_rule`                               | The rule is malformed; `issues` lists every problem           |
| `registry.register()`                          | `DuplicateRuleError`                   | `duplicate_rule`                             | The same id and version is already registered                 |
| `registry.register()`                          | `DependencyCycleError`                 | `dependency_cycle`                           | `dependsOn` would form a cycle; `cycle` lists it              |
| `engine.evaluate()`, `validateContext()`       | `ContextValidationError`               | `invalid_context`                            | The context is malformed; `issues` lists every problem        |
| `engine.evaluate()`                            | `VersionPinError`                      | `version_pin`                                | `pins.engine` differs, or a pinned rule version is missing    |
| `engine.evaluate()`                            | `WorldCheckError`                      | `invalid_input`, `invalid_clock`             | Datasets are malformed or share a name; the clock is invalid  |
| `parseJson()`, `jsonDataset()`, `csvDataset()` | `InputError`                           | `invalid_input`                              | Invalid JSON or UTF-8, a limit exceeded, a forbidden key      |
| `compileSafeRegex()`                           | `UnsafeRegexError`                     | `unsafe_regex`                               | A pattern is invalid or fails the safety screen               |
| `parseSelector()`, `select()`                  | `SelectorError`                        | `invalid_selector`                           | A field path cannot be parsed                                 |
| `loadPack()`, `loadBuiltinPack()`              | `PackError` (from `@worldcheck/packs`) | —                                            | The pack is invalid; `problems` lists every issue             |
| `loadBuiltinPack()`                            | `RangeError`                           | —                                            | No built-in pack has that id                                  |
| `pseudonymize()`, `maskDataset()`              | `RangeError`                           | —                                            | The pseudonymization key is shorter than 16 characters        |

Error messages never quote values from your data. A JSON syntax error, for
example, reports the kind of error and its position, not the text around it.

### Handling them

```ts
import {
  ContextValidationError,
  InputError,
  RuleValidationError,
  WorldCheckError,
  csvDataset,
} from '@worldcheck/core';

try {
  const customers = await csvDataset('customers', source);
  const report = await engine.evaluate({ datasets: [customers] }, context);
  // ...
} catch (error) {
  if (error instanceof InputError) {
    console.error(`Cannot read the input: ${error.message}`); // includes the line, when known
  } else if (error instanceof ContextValidationError || error instanceof RuleValidationError) {
    for (const issue of error.issues) console.error(`${issue.path}: ${issue.message}`);
  } else if (error instanceof WorldCheckError) {
    console.error(`${error.code}: ${error.message}`);
  } else {
    throw error;
  }
}
```

## Problems that become findings

`engine.evaluate()` never rejects because of a rule. Whatever a rule does, it
ends as one finding, and when the engine decided the outcome, the finding has a
`reason` with one of these codes:

| `reason.code`                              | Outcome          | What happened                                           |
| ------------------------------------------ | ---------------- | ------------------------------------------------------- |
| `missing_context`                          | `unknown`        | A required fact or context field was not supplied       |
| `out_of_scope`                             | `not_applicable` | Jurisdiction, industry or purpose does not match        |
| `not_yet_effective`, `no_longer_effective` | `not_applicable` | The `asOf` date is outside the rule's effective dates   |
| `excluded_draft`, `excluded_deprecated`    | `not_assessed`   | The rule's lifecycle was not included in this run       |
| `dependency_missing`                       | `not_assessed`   | A prerequisite rule is not registered                   |
| `dependency_not_passed`                    | `not_assessed`   | A prerequisite did not pass                             |
| `dependency_excluded`                      | `not_assessed`   | A prerequisite was excluded by lifecycle                |
| `dependency_not_applicable`                | `not_applicable` | Every prerequisite that did not pass was not applicable |
| `rule_error`                               | `not_assessed`   | The rule threw or rejected                              |
| `timeout`                                  | `not_assessed`   | The rule ran past its time limit                        |
| `invalid_result`                           | `not_assessed`   | The rule returned something that is not a valid result  |
| `unsupported_check`                        | `not_assessed`   | No handler is registered for the declarative check type |
| `invalid_check`                            | `not_assessed`   | The declarative check's parameters are invalid          |

`unknown` findings, and `not_assessed` findings with `rule_error`, `timeout`,
`invalid_result`, `unsupported_check`, `invalid_check`, `dependency_missing`
or `dependency_not_passed`, make the report `review_required` (unless
something failed), because a person has to look. Exclusions by lifecycle or
scope do not.

### Reading them from a report

```ts
for (const finding of report.findings) {
  if (finding.reason !== undefined) {
    console.log(finding.ruleId, finding.outcome, finding.reason.code, finding.reason.detail ?? '');
  }
  if (finding.missingFacts !== undefined) {
    console.log(`  needs: ${finding.missingFacts.join(', ')}`);
  }
}
```

A rule's own error message is hidden by default, because it might quote the
value that caused it. While developing a rule, show it with
`new Engine({ exposeErrorMessages: true })`; leave it off for reports you
share.

## In your own rules

- Return `{ outcome: 'unknown', missingFacts: [...] }`, or call
  `ctx.requireFact(key)`, when you need information you do not have. Never
  return `pass` for "could not tell".
- Throwing is fine: the finding becomes `not_assessed` with `rule_error`, and
  no other rule is affected.
- In loops over many records, call `ctx.checkTime()` every few thousand
  iterations, so a time limit can stop the rule. Asynchronous rules should
  watch `ctx.signal`.
- Never put a raw value in `message`, `note` or `maskedValue`. Use
  `maskValue()` or `maskString()` from `@worldcheck/core`.

## On the command line

The CLI prints errors to standard error as `worldcheck: <message>`, and lists
every problem of a config file or rule pack on its own line. The exit code says
what kind of problem it was:

| Code | Meaning                                                                             |
| ---- | ----------------------------------------------------------------------------------- |
| `0`  | The run finished and nothing reached the `--fail-on` level.                         |
| `1`  | Findings reached the `--fail-on` level, or `verify` found a problem.                |
| `2`  | Usage, configuration or input error. Nothing was evaluated.                         |
| `3`  | Internal error. Please [report it](https://github.com/khalilbnd/worldcheck/issues). |

Common messages and their fixes are on the [Troubleshooting](./troubleshooting.md)
page.
