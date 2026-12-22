---
title: 'Rule: quality.language.codes (language codes are valid ISO 639-1 codes)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.language.codes`
**Title:** Language codes are valid ISO 639-1 codes

Fields that hold a language (`language`, `lang`, `locale`, `preferred_language`) should use ISO 639-1 two-letter codes, optionally with a region as in `fr-DZ` or `pt_BR`.

| Outcome          | When                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `fail`           | A value that is not a known two-letter ISO 639-1 code, alone or followed by `-` or `_` and a valid country code. |
| `pass`           | Every value is a valid code.                                                                                     |
| `not_applicable` | No matching fields.                                                                                              |

**Fields it looks at:** `language`, `lang`, `locale`.

## How to build it

Add the ISO 639-1 list next to `COUNTRY_CODES` in `packages/core/src/codes.ts` (as data, a sorted array), then follow `quality.country.codes`. Matching is case-insensitive for the language part.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
