---
description: How to set up WorldCheck locally, the rules every change keeps, and how to write and test a rule.
---

# Contributing

WorldCheck checks data and people may act on what it reports, so the bar for
correctness is high. This page is a summary. The full guide, with the pull
request checklist, is
[CONTRIBUTING.md](https://github.com/khalilbnd/worldcheck/blob/main/CONTRIBUTING.md).
Report security problems privately, as described in
[SECURITY.md](https://github.com/khalilbnd/worldcheck/blob/main/SECURITY.md).

## Ways to help

- **Fix a rule or its citation** in a jurisdiction pack, with the official source.
- **Write a rule.** Issues labelled `good first rule` are small and spell out the expected behavior.
- **Review a draft rule pack** against its source, if you know the law it covers.
- **Report a bug** with a small input of made-up values.
- **Improve these docs.** Every page has an edit link at the bottom.

## Setting up

You need Node.js 22.12 or later and pnpm. The pnpm version is pinned in
`package.json`, and `corepack enable` installs it.

```sh
git clone https://github.com/khalilbnd/worldcheck.git
cd worldcheck
pnpm install
pnpm check      # format, lint, typecheck, tests with coverage, build
```

`pnpm check` is what CI runs on every pull request.

| Command                                | What it does                                    |
| -------------------------------------- | ----------------------------------------------- |
| `pnpm test`                            | All tests                                       |
| `pnpm --filter @worldcheck/core test`  | One package's tests                             |
| `pnpm docs:dev`                        | This documentation site, live                   |
| `pnpm --filter @worldcheck/packs seal` | Recompute rule pack hashes after editing a pack |
| `node scripts/bench.mjs --rows 100000` | Benchmark, after `pnpm build`                   |
| `pnpm changeset`                       | Describe your change for the changelog          |

## The rules every change keeps

1. A technical result is never presented as legal compliance.
2. Missing context gives `unknown`, never `pass`.
3. Same input, same report: no randomness, no clock (use `asOf`), no dependence on rule order.
4. No raw values in reports. Evidence carries field paths and masked values only.
5. No `eval`, no network, no telemetry, in any form.
6. No Node.js-only APIs in `core`, `quality`, `privacy`, `integrity`, `packs` (except `packs/node`) or `report`.
7. Every change ships with tests. Coverage stays at or above 90% for `core` and 80% for the other packages.

## Writing a rule

Quality, privacy and integrity rules live in `packages/<domain>/src/rules.ts`.
A good rule has an id like `quality.email.format`, a title that states the
expectation, a severity and a remediation. It returns `not_applicable` when
the data has nothing for it to check and `unknown` when it cannot decide. It
calls `ctx.checkTime()` in loops over records. The shape of a rule is
described in [Types](../api/types.md#coderule).

Test at least one `pass` and one `fail`, and `not_applicable` and `unknown`
where they apply. Quality rule cases go in
`packages/quality/test/fixtures/rule-cases.json`:

```json
{
  "rule": "quality.email.format",
  "case": "one invalid address",
  "datasets": [
    {
      "name": "customers",
      "records": [{ "email": "ana@example.com" }, { "email": "ana.example.com" }]
    }
  ],
  "outcome": "fail"
}
```

If a change alters what an existing rule reports, bump that rule's `version`.

A rule in a jurisdiction pack is written from the official text and cites the
exact article in `references`. It gets tests in the pack's `tests.json`, then
`pnpm --filter @worldcheck/packs seal` updates the hashes. New pack rules are
`draft`; only a reviewer who did not write a rule can move it to `reviewed`.
See [Rule packs](../guide/rule-packs.md#contributing-a-pack).

## Pull requests

- One change per pull request.
- Add a changeset (`pnpm changeset`) for anything users will notice: `patch` for fixes, `minor` for new rules and features. A breaking change to a stable API needs a discussion first.
- Never commit real personal data. Use `example.com` addresses and invented names.

WorldCheck is licensed under Apache 2.0, and contributions are under the same
terms. There is no separate contributor license agreement.
