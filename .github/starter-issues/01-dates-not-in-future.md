---
title: 'Rule: quality.dates.not-in-future (dates of past events are not in the future)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.dates.not-in-future`
**Title:** Dates of past events are not in the future

Fields that record something that already happened (`created_at`, `signup_date`, `order_date`, `paid_on`, `registered`) should not hold a date after the run's reference date (`ctx.asOf`). A future signup date usually means a typo in the year or a swapped day and month.

| Outcome          | When                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `fail`           | A date or date-time after `asOf`. Leave values that are not valid dates alone; `quality.dates.format` reports them. |
| `pass`           | All matching values are on or before `asOf`.                                                                        |
| `not_applicable` | No matching fields, or only blank values.                                                                           |

**Fields it looks at:** `created`, `signup`, `registered`, `joined`, `ordered`, `order`, `paid`, `purchased`, `submitted` together with a date-like token (`date`, `at`, `on`, `time`), or names ending in `_at` / `At`.

## How to build it

Use `fieldRule` like `quality.dates.plausible-birth-dates`, which already compares a date to `ctx.asOf`. Keep the name matcher strict: `due_date` or `expires_at` are allowed to be in the future.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
