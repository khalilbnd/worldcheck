# Contributing to WorldCheck

Thank you for helping. WorldCheck checks data against quality, privacy and integrity rules and explains every result. People may act on what it reports, so the bar for correctness is high, and the rules below exist to keep it there.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Fix a rule or its citation.** Open a [rule correction](https://github.com/khalilbnd/worldcheck/issues/new?template=rule_correction.yml) with the official source. This is the most valuable help for the jurisdiction packs.
- **Write a rule.** Issues labelled [`good first rule`](https://github.com/khalilbnd/worldcheck/labels/good%20first%20rule) are small, self-contained rules with the expected behaviour spelled out.
- **Review a draft rule pack** against its source, if you know the law it covers. See [GOVERNANCE.md](GOVERNANCE.md#rule-packs).
- **Report a bug**, with a small input of made-up values.
- **Improve the docs.** If the getting-started page lost you, that is a bug.

Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Setting up

You need Node.js 22.12 or later and pnpm (the version is pinned in `package.json`; `corepack enable` installs it).

```sh
git clone https://github.com/khalilbnd/worldcheck.git
cd worldcheck
pnpm install
pnpm check      # format, lint, typecheck, tests with coverage, build
```

`pnpm check` is what CI runs on every pull request, along with the release gates in `scripts/`. If it passes locally, CI almost always passes too.

| Command                                | What it does                                    |
| -------------------------------------- | ----------------------------------------------- |
| `pnpm test`                            | All tests                                       |
| `pnpm --filter @worldcheck/core test`  | One package's tests                             |
| `pnpm docs:dev`                        | The documentation site, live                    |
| `pnpm --filter @worldcheck/packs seal` | Recompute rule pack hashes after editing a pack |
| `node scripts/bench.mjs --rows 100000` | Benchmark (after `pnpm build`)                  |
| `pnpm changeset`                       | Describe your change for the changelog          |

## The rules every change keeps

1. **A technical result is never presented as legal compliance.** Outcomes are `pass`, `fail`, `unknown`, `not_assessed` and `not_applicable`. Wording in messages, docs and reports must not say or suggest that data "complies" with a law.
2. **Missing context gives `unknown`, never `pass`.** If a rule needs a fact the user did not supply, it says so.
3. **Same input, same report.** No randomness, no dependence on the clock (use `asOf`), no dependence on rule order or timing.
4. **No raw values in reports.** Evidence carries field paths and masked values only. Never put a value from the data into a message or note.
5. **No `eval`, no network, no telemetry**, in any form. Rules are data; expressions are interpreted.
6. **The core stays portable:** no Node-only APIs in `core`, `quality`, `privacy`, `integrity`, `packs` (except `packs/node`) or `report`.
7. **Every change ships with tests.** Coverage must stay at or above 90% for `core` and 80% for the other packages.

## Writing a rule

### A data quality, privacy or integrity rule

Rules live in `packages/<domain>/src/rules.ts`. A good rule:

- has an id like `quality.email.format` (domain, subject, what is checked);
- has a title that states the expectation ("Email addresses are valid"), a description, a severity and a remediation;
- returns `not_applicable` when the data has nothing for it to check, and `unknown` when it cannot decide;
- reports evidence as field paths and masked values, using the helpers the other rules use;
- calls `ctx.checkTime()` in loops over records, or counts through a `Tally`, which does it for you.

Add tests for at least one `pass`, one `fail` and, where they apply, `not_applicable` and `unknown`. For quality rules, add cases to `packages/quality/test/fixtures/rule-cases.json`; each case is a small dataset with made-up values and the expected outcome. For privacy and integrity rules, add a test to that package's `test/` folder in the same style as its neighbours.

A quality rule case:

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

If a change alters what an existing rule reports, bump that rule's `version` and say so in the changeset.

### A rule in a jurisdiction pack

Read [Rule packs](docs/guide/rule-packs.md) first. In short:

1. Write the rule from the official text, and cite the exact article and paragraph in `references`. Do not turn a provision into a rule it doesn't contain.
2. Add tests to the pack's `tests.json` for every outcome the rule can give.
3. Run `pnpm --filter @worldcheck/packs seal` and commit the updated hashes.
4. New rules are `draft`. Only a reviewer who did not write the rule can move it to `reviewed` (see [GOVERNANCE.md](GOVERNANCE.md#rule-packs)).

## Pull requests

- Keep a pull request to one change. Small ones get reviewed faster.
- Add a changeset (`pnpm changeset`) for anything users will notice. Pick `patch` for fixes, `minor` for new rules and features. A breaking change to a stable API needs a discussion first (see [API stability](docs/guide/api-stability.md)).
- Fill in the pull request checklist.
- Never commit real personal data, even "test" data copied from a real system. Use `example.com` addresses and invented names.
- CI must be green. A maintainer reviews within a week; ping the pull request if you hear nothing.

## Licence

WorldCheck is licensed under Apache 2.0. By contributing, you agree that your contribution is licensed under the same terms (section 5 of the licence). There is no separate contributor licence agreement.
