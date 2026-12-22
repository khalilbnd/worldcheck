---
title: 'Rule: quality.values.mojibake (text has no broken character encoding)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.values.mojibake`
**Title:** Text has no broken character encoding

Text that was saved as UTF-8 and read back as Latin-1 (or the other way round) shows typical sequences: `Ã©` for `é`, `â€™` for `’`, `Ã¶` for `ö`. They are a sure sign of an encoding problem in an import or export.

| Outcome          | When                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fail`           | Text containing one of the typical sequences: `Ã` followed by a character in the range U+0080 to U+00BF, `â€` followed by another character, or the replacement character U+FFFD. |
| `pass`           | No text value contains such a sequence.                                                                                                                                           |
| `not_applicable` | The data has no text values.                                                                                                                                                      |

**Fields it looks at:** any text field.

## How to build it

Follow `quality.values.control-characters`, which also looks at every text value. Report the field path and a masked value; never put the text in the note. Add a test with `café` written correctly (pass) and as `cafÃ©` (fail).

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
