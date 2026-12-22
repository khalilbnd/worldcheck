---
title: 'Rule: quality.ages.plausible (ages are plausible)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.ages.plausible`
**Title:** Ages are plausible

Fields that hold a person's age should be whole numbers from 0 to 130.

| Outcome          | When                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `fail`           | A negative number, a number above 130, or a number with a fractional part. Text that is not a number is not judged here. |
| `pass`           | All values are plausible.                                                                                                |
| `not_applicable` | No matching fields.                                                                                                      |

**Fields it looks at:** `age` (exact token; not `page`, `usage` or `mileage`).

## How to build it

Use `fieldRule`. The token matcher already splits `customer_age` into `customer` and `age`, so `usage` will not match `age`; add a test that proves it.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
