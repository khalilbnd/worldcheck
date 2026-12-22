---
title: 'Rule: quality.booleans.consistent (each yes/no field uses one representation)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.booleans.consistent`
**Title:** Each yes/no field uses one representation

A field that means yes/no should use one representation throughout: `true`/`false`, `yes`/`no`, `1`/`0` or `Y`/`N`. Mixing them in one field breaks filters and counts downstream.

| Outcome          | When                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`           | A field with values from more than one representation, for example both `yes` and `true`. Evidence: the records that use the less common representation. |
| `pass`           | Every boolean-like field uses one representation.                                                                                                        |
| `not_applicable` | No field has only boolean-like values, or the boolean-like fields have fewer than 2 distinct values.                                                     |

**Fields it looks at:** any field whose values are all boolean-like (`true`, `false`, `yes`, `no`, `y`, `n`, `1`, `0`, `on`, `off`, in any case, as text or as JSON booleans and numbers).

## How to build it

Collect values per field path first (like `quality.fields.mixed-types`). A field that holds `1` and `0` and also other numbers is not a boolean field; skip it.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
