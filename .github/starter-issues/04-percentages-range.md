---
title: 'Rule: quality.percentages.range (percentages are within range)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.percentages.range`
**Title:** Percentages are within range

Fields named as percentages (`discount_pct`, `tax_rate`, `completion_percent`) should hold values from 0 to 100. A field whose values are all between 0 and 1 is a fraction, which is fine too.

| Outcome          | When                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`           | A number below 0 or above 100. If every value of the field is between 0 and 1, treat the field as fractions and report values above 1 instead. |
| `pass`           | All values are in range.                                                                                                                       |
| `not_applicable` | No matching fields, or no numeric values.                                                                                                      |

**Fields it looks at:** `percent`, `percentage`, `pct`, `rate` (but not `rate_limit` or `exchange_rate`).

## How to build it

This rule needs to look at a whole field before judging single values, so write it like `quality.fields.mixed-types` (collect per field, then decide) rather than with `fieldRule`. Number values and numeric strings both count.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
