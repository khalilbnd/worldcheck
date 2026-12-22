---
title: 'Rule: quality.names.no-digits (person names contain no digits)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.names.no-digits`
**Title:** Person names contain no digits

A person's first, last or full name should not contain digits. Digits there usually mean an id or a phone number in the wrong column.

| Outcome          | When                                |
| ---------------- | ----------------------------------- |
| `fail`           | A text value that contains a digit. |
| `pass`           | No name value contains a digit.     |
| `not_applicable` | No matching fields.                 |

**Fields it looks at:** `first_name`, `last_name`, `full_name`, `given_name`, `family_name`, `surname`, `forename` (the token `name` together with one of `first`, `last`, `full`, `given`, `family`, or the tokens `surname` / `forename`).

## How to build it

Use `fieldRule`. Do not match `name` on its own: `product_name` and `file_name` may contain digits. Mask the value in evidence like every other rule; a name is personal data.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
