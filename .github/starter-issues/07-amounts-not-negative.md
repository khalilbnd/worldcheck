---
title: 'Rule: quality.amounts.not-negative (prices and quantities are not negative)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.amounts.not-negative`
**Title:** Prices and quantities are not negative

Prices, quantities and totals are rarely negative. When they are, it is either a refund recorded in the wrong field or a data error, and either way someone should look.

| Outcome          | When                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`           | A negative number. Severity `low`: the outcome is `fail`, but the remediation should say that refunds may be intended and belong in a separate field. |
| `pass`           | No negative values in matching fields.                                                                                                                |
| `not_applicable` | No matching fields or no numeric values.                                                                                                              |

**Fields it looks at:** `price`, `quantity`, `qty`, `total`, `subtotal`, `unit_price`, `cost` (but not `balance`, `adjustment`, `delta`, `refund`, `discount` or `change`).

## How to build it

Use `fieldRule`. Numeric strings such as `"-12.50"` count as numbers; anything that is not a number is left to `quality.amounts.numeric`.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
