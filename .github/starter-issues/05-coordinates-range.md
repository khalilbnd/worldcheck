---
title: 'Rule: quality.coordinates.range (coordinates are valid latitudes and longitudes)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.coordinates.range`
**Title:** Coordinates are valid latitudes and longitudes

Latitude must be between -90 and 90, longitude between -180 and 180. Values outside that range are usually swapped columns or coordinates in another projection.

| Outcome          | When                                                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`           | A latitude outside -90 to 90, or a longitude outside -180 to 180. Also report a record where latitude and longitude are both exactly 0 ("null island"), with a note saying it is likely a default value. |
| `pass`           | All values are in range.                                                                                                                                                                                 |
| `not_applicable` | No matching fields.                                                                                                                                                                                      |

**Fields it looks at:** `lat`, `latitude` and `lng`, `lon`, `long`, `longitude`.

## How to build it

Use `fieldRule` with two matchers, one per kind of field. Watch out for `long` meaning something else (`long_description`): require the field name to be exactly one of the tokens, or to end with it.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
