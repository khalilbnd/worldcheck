# Evaluator behavior

This is the written specification of how `@worldcheck/core` evaluates rules. The tests in `packages/core/test/` check each statement here; a change to this behavior is a contract change and needs a changeset.

## Inputs

An evaluation takes three things:

- **Input:** zero or more named datasets, each a list of JSON records.
- **Context:** jurisdictions, industry, purpose, facts about the organization, an optional `asOf` date and optional version pins.
- **Options:** which domains, rule ids or tags to run, and whether to include `draft` or `deprecated` rules.

The context is validated and deep-copied before use. Unknown properties, malformed dates, non-JSON values and the keys `__proto__`, `constructor` and `prototype` are rejected. Rules receive a frozen copy, so one rule cannot change what another sees.

## Outcomes

Every selected rule produces exactly one finding with one of five outcomes:

| Outcome          | Meaning                                                             |
| ---------------- | ------------------------------------------------------------------- |
| `pass`           | The rule ran and its technical condition holds.                     |
| `fail`           | The rule ran and its technical condition does not hold.             |
| `unknown`        | The rule could not decide, usually because a fact was not supplied. |
| `not_assessed`   | The rule was not run, or did not finish. `reason` says why.         |
| `not_applicable` | The rule does not apply to this context or date.                    |

When the engine rather than the rule decides the outcome, the finding has a `reason` with a code from a fixed list (`missing_context`, `out_of_scope`, `timeout`, `rule_error` and so on).

## Order of checks for each rule

For each rule the engine checks the following, in this order, and stops at the first that settles the outcome:

1. **Lifecycle.** `draft` rules are `not_assessed` (`excluded_draft`) unless `includeDraft` is set. `deprecated` rules are `not_assessed` (`excluded_deprecated`) unless `includeDeprecated` is set; the finding names the replacement rules.
2. **Effective dates.** Before `effectiveFrom` or after `effectiveUntil` (both inclusive), the rule is `not_applicable`. The reference date is `context.asOf`, or the clock's UTC date.
3. **Applicability.** For each restricted field (jurisdictions, industries, purposes):
   - context matches → continue;
   - context present but no match → `not_applicable` (`out_of_scope`);
   - context absent → `unknown` (`missing_context`), naming the missing field.

   A definite mismatch wins over a missing field.

4. **Prerequisites** (`dependsOn`). The rule waits for its prerequisites. If one is not registered: `not_assessed` (`dependency_missing`). If any did not pass:
   - excluded by lifecycle → `not_assessed` (`dependency_excluded`);
   - all `not_applicable` → `not_applicable` (`dependency_not_applicable`);
   - otherwise → `not_assessed` (`dependency_not_passed`), listing each prerequisite and its outcome.
5. **Required facts** (`requires.facts`). Any fact that is absent or `null` makes the rule `unknown` (`missing_context`), and the finding names every missing fact. **A rule whose required context is missing never defaults to pass.**
6. **Execution.** The rule runs, subject to the controls below.

## Execution controls

- **Isolation.** A rule that throws or rejects becomes `not_assessed` (`rule_error`); other rules are unaffected and the run continues. The error's message is hidden by default, because it may quote a raw value; `exposeErrorMessages` shows it.
- **Missing facts at run time.** `ctx.requireFact(key)` stops the rule with `unknown` and names the fact.
- **Timeouts.** Every rule has a time limit: its `timeoutMs`, or the engine default (10 s), at most 600 s. When the time limit passes, the rule's `signal` is aborted and the finding becomes `not_assessed` (`timeout`). A rule that blocks the thread in a synchronous loop cannot be preempted in a single JavaScript thread; it must check `signal`. Running untrusted code in workers or isolates is planned after v1.0.
- **Concurrency.** Rules run as soon as their prerequisites have finished, up to `concurrency` at once (default 8). Timing never affects the report.
- **Result validation.** A result that is not an object, has an invalid outcome, or has malformed evidence becomes `not_assessed` (`invalid_result`). Only known evidence fields are kept; text is length-limited; at most `maxEvidencePerFinding` items are kept (default 100), and the rest are counted in `evidenceOmitted`.
- **Declarative checks.** A declarative rule's `check.type` is executed by a check handler registered with the engine. With no handler, the outcome is `not_assessed` (`unsupported_check`).

## Dependencies

Rules declare prerequisites with `dependsOn`. The registry rejects any registration that would create a cycle, considering every registered version of every rule. Prerequisites left out by a domain, id or tag filter are added to the run automatically.

## Overall status

| Status            | When                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`            | At least one finding failed.                                                                                                                                                |
| `review_required` | Nothing failed, but at least one finding is `unknown`, or `not_assessed` because of an error, timeout, invalid result, unsupported check, or unmet or missing prerequisite. |
| `pass`            | Nothing above, and at least one finding passed.                                                                                                                             |
| `not_assessed`    | Nothing was assessed.                                                                                                                                                       |

Rules excluded on purpose (drafts, deprecated, out of scope) do not require review. A `pass` is a technical result about the supplied data and facts. The report says so in `statusExplanation`, and every report carries a fixed `disclaimer` that cannot be turned off.

## Determinism

The same input, context, options, rule versions and engine version produce byte-identical reports, apart from `generatedAt`. To achieve this:

- the clock is injected (`clock` option); with a fixed clock the report is fully identical;
- findings are sorted by domain, rule id and version, and evidence by dataset, record, path, note and masked value, all by code-point order and never by locale;
- the report records only the keys of supplied facts, sorted, never their values;
- no timing data (durations) is included in reports;
- `canonicalJson` serializes any value with sorted keys for hashing and comparison.

## Versions

- `context.pins.engine` refuses the run if the engine version differs.
- `context.pins.rules` selects exact rule versions; a pin to a version that is not registered refuses the run.
- `context.pins.rulesets` is recorded in the report (rule packs arrive in phase 4).

## What reports never contain

Reports contain no raw data values by default: only dataset names, record indexes, field paths and values that rules have masked. Supplied fact values are not copied, and rule error messages are hidden unless enabled.
