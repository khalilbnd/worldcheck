---
description: How the WorldCheck packages fit together, what happens during a run, where to extend the engine, and the decisions behind the design.
---

# Architecture

WorldCheck is a small, dependency-free engine with the rules, inputs and
outputs in separate packages around it. This page shows how they connect. The
exact behavior of the engine is specified on the
[Evaluator behavior](../architecture/evaluator.md) page.

## Packages

```text
                 @worldcheck/cli   (the worldcheck command, Node.js)
                        │
     ┌──────────────┬───┴──────────┬──────────────┬──────────────┐
     ▼              ▼              ▼              ▼              ▼
  quality        privacy       integrity        packs         report
  19 rules,      detection,    6 rules          loader,       HTML report,
  json-schema    masking,                       4 draft       audit records
  check          6 rules,                       packs
                 personal-data check
     │              │              │              │              │
     └──────────────┴──────┬───────┴──────────────┴──────────────┘
                           ▼
                    @worldcheck/core
     contracts · registry · evaluator · input · checks · hashing · text report
```

- **`core`** defines the contracts (rules, context, findings, reports), holds
  the registry and the evaluator, reads JSON and CSV, runs the built-in
  declarative checks and renders text reports. It has no runtime dependencies.
- **`quality`**, **`privacy`** and **`integrity`** each add rules, and
  `quality` and `privacy` each add a check type (`json-schema`,
  `personal-data`). They depend only on `core`.
- **`packs`** validates, hash-checks and registers rule packs. Pack rules are
  declarative, and every built-in pack uses the `personal-data` check, so an
  engine that loads them also needs `privacy`.
- **`report`** turns a report into HTML and makes audit records.
- **`cli`** wires all of them to files, a config file and exit codes.

Every package except the CLI and `@worldcheck/packs/node` is portable: no
Node.js APIs, so it runs in browsers too. Lint rules and a bundle test in CI
keep it that way.

## What happens in a run

The `worldcheck check` command does, in order:

1. **Settings.** Read `worldcheck.config.json` if there is one, then apply
   command-line flags on top. Unknown keys are errors.
2. **Input.** Read each file into a dataset: CSV and TSV as a stream with
   `csvDataset`, JSON with `jsonDataset`. Problems the parser can tolerate are
   recorded with the dataset, not thrown.
3. **Engine.** Create an engine, register the quality, privacy and integrity
   rules, your own declarative rules (`--rules`) and, for `evaluate`, the rule
   packs that cover the jurisdiction.
4. **Evaluate.** For each selected rule, the engine checks lifecycle, effective
   dates, applicability, prerequisites and required facts, then runs the rule
   with a time limit. A rule that throws, times out or returns something
   invalid becomes `not_assessed`; the run carries on.
5. **Report.** Findings are sorted, counted and given an overall status. The
   inputs are fingerprinted. The report is written as text, JSON or HTML.
6. **Audit.** With `--audit-log`, a record chained to the previous one is
   appended to the log.
7. **Exit code.** `0`, or `1` when findings reach the `--fail-on` level; `2`
   for usage and input errors; `3` for internal errors.

From code, steps 2 to 6 are calls you make yourself; see the
[library guide](./library.md).

## Extension points

| You want to                                  | Use                                                                                                             |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Check something specific to your data        | A [declarative rule](./data-quality.md#declarative-rules) in a JSON file, with `--rules` or `registry.register` |
| Check something declarative rules cannot say | A code rule with `evaluate(ctx)`; see the [Types](../api/types.md#coderule) page                                |
| Add a new kind of declarative check          | `engine.registerCheckType(type, handler)`; building blocks are in the experimental `@worldcheck/core/extend`    |
| Cover a law or policy                        | A [rule pack](./rule-packs.md#contributing-a-pack): data, sources and tests, sealed with hashes                 |
| Show results somewhere else                  | Read the JSON report; its [JSON Schema](./reports.md#json) is part of the stable API                            |

## Design decisions

The choices that shaped the engine are recorded as architecture decision
records:

| Decision                                                      | Record                                         |
| ------------------------------------------------------------- | ---------------------------------------------- |
| Node.js LTS first, with a portable core                       | [ADR-001](../adr/001-runtime.md)               |
| Rules are declarative data or TypeScript code                 | [ADR-002](../adr/002-rule-format.md)           |
| Local-first: no telemetry, no network                         | [ADR-003](../adr/003-data-handling.md)         |
| A JSON Schema validator that never generates code             | [ADR-006](../adr/006-json-schema-validator.md) |
| A built-in SHA-256 for fingerprints and pseudonyms            | [ADR-007](../adr/007-hashing.md)               |
| Rule packs are sealed data, draft until a person reviews them | [ADR-008](../adr/008-rule-packs.md)            |
| Command line, HTML reports and chained audit records          | [ADR-009](../adr/009-cli-reports-audit.md)     |

## Guarantees the design keeps

- **Determinism.** No randomness, an injected clock, sorting by code point and
  never by locale, and no timings in reports. The same inputs give the same
  report bytes.
- **No dynamic code.** Rules and packs are data; expressions are parsed and
  interpreted. Lint bans `eval` and `new Function`, and CI scans the built
  packages.
- **Isolation of rule failures.** One broken rule gives one `not_assessed`
  finding, never a failed run.
- **Masked evidence.** The engine copies only known evidence fields and limits
  their length. A property test checks that random input values never appear
  in JSON or text reports.
