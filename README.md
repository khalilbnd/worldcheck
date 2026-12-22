# WorldCheck

> **Working title.** The project name is not final (see [ADR-005](docs/adr/005-name.md)). Nothing is published yet.

WorldCheck is an open-source TypeScript engine that evaluates data against quality, integrity, privacy and jurisdiction-specific rules, and produces explainable, reproducible reports.

> **Disclaimer.** WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Principles

- **Honest results.** Every rule result is `pass`, `fail`, `unknown`, `not_assessed` or `not_applicable`. Missing context gives `unknown`, never `pass`.
- **Reproducible.** The same input with the same rule and engine versions gives the same report, apart from the timestamp.
- **Private by default.** Reports contain field paths and masked values, never raw sensitive values. No telemetry and no network calls.
- **Small core.** `@worldcheck/core` has no runtime dependencies and avoids Node.js-only APIs.

## Status

**1.0.0-rc.2**, a release candidate, on npm under the `next` tag (`npm install @worldcheck/cli@next`). All six phases of the implementation plan are in place:

- `@worldcheck/cli`: the `worldcheck` command: `validate`, `check` by domain, `evaluate` by jurisdiction, `report`, `verify` and `rules`, with CI exit codes and a `worldcheck.config.json` file.
- `@worldcheck/core`: contracts, rule registry, evaluator, JSON and streaming CSV input, declarative checks, a safe expression language and a text report.
- `@worldcheck/quality`: 19 data quality rules and a `json-schema` check type.
- `@worldcheck/privacy`: personal data detection with confidence scores, classification, masking, keyed pseudonymization and 6 privacy rules.
- `@worldcheck/integrity`: orphaned references, check digits, near-duplicates, line totals, date order and dataset fingerprints.
- `@worldcheck/packs`: rule pack specification and validating loader, with **draft** packs for the GDPR and Algeria Law 18-07, and skeletons for California (CCPA) and Brazil (LGPD). No qualified lawyer has reviewed the packs yet.
- `@worldcheck/report`: self-contained HTML reports and chained audit records.

The stable API is listed in [API stability](docs/guide/api-stability.md). A full check runs at about 27,000 records per second ([benchmarks](docs/guide/benchmarks.md)).

## Quick look

```sh
npx worldcheck check customers.csv                    # quality, privacy and integrity
npx worldcheck check customers.csv -o report.html     # self-contained HTML report
npx worldcheck evaluate -j EU customers.csv --facts facts.json --include-draft
```

The [getting started guide](docs/guide/getting-started.md) goes from nothing to a first report in about ten minutes. Until the packages are on npm, it explains how to install them from this repository.

## Documentation

The documentation site is built from [`docs/`](docs/) with `pnpm docs:dev`.

- [Get started](docs/guide/getting-started.md), [reading a report](docs/guide/reports.md), [examples](docs/guide/examples.md)
- [Command line](docs/guide/cli.md), [configuration file](docs/guide/configuration.md), [audit records](docs/guide/audit.md), [library API](docs/guide/library.md)
- [Data quality](docs/guide/data-quality.md), [privacy and integrity](docs/guide/privacy-integrity.md), [rule packs](docs/guide/rule-packs.md)
- [API stability](docs/guide/api-stability.md), [benchmarks](docs/guide/benchmarks.md), [security review](docs/guide/security-review.md)
- [Evaluator specification](docs/architecture/evaluator.md) and [architecture decisions](docs/adr/README.md)
- JSON Schemas: [`packages/core/schemas/`](packages/core/schemas/)

Examples: [a customer file](examples/customers/README.md), [customers and orders](examples/customers-orders/README.md), [one dataset, two jurisdictions](examples/jurisdictions/README.md).

## Contributing

Contributions are welcome, especially rules and reviews of the jurisdiction packs. Start with [CONTRIBUTING.md](CONTRIBUTING.md); issues labelled `good first rule` are a good first step. How decisions and rule corrections are handled is in [GOVERNANCE.md](GOVERNANCE.md), plans in [ROADMAP.md](ROADMAP.md), and changes in [CHANGELOG.md](CHANGELOG.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Development

Requires Node.js 22.12 or later and pnpm 12.

```sh
pnpm install
pnpm check      # format, lint, typecheck, tests with coverage, build (including the docs site)
pnpm --filter @worldcheck/core gate   # Phase 1 exit gate against the built package
pnpm gate:alpha                       # Phase 2 exit gate: install the packed alpha in a clean project
pnpm gate:phase3                      # Phase 3 exit gate: privacy and integrity in one report
pnpm gate:phase4                      # Phase 4 exit gate: EU and Algeria rule packs
pnpm gate:phase5                      # Phase 5 exit gate: follow the quick start in a clean folder
pnpm gate:phase6                      # Phase 6 exit gate: the launch checklist
pnpm bench                            # benchmarks on 100k and 1M rows
```

## License

[Apache License 2.0](LICENSE)
