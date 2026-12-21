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

Phase 1 (foundation) of the implementation plan: the core contracts, rule registry and evaluator. Data adapters, the quality, privacy and integrity domains, rule packs and the CLI follow in later phases.

## Quick look

```ts
import { Engine, RuleRegistry } from '@worldcheck/core';

const registry = new RuleRegistry();
registry.register({
  id: 'demo.retention-period-defined',
  version: '1.0.0',
  domain: 'privacy',
  title: 'A retention period is defined',
  severity: 'medium',
  status: 'approved',
  requires: { facts: ['organization.retentionPeriodDays'] },
  evaluate: (ctx) => {
    const days = ctx.requireFact('organization.retentionPeriodDays');
    return typeof days === 'number' && days > 0 ? { outcome: 'pass' } : { outcome: 'fail' };
  },
});

const report = await new Engine({ registry }).evaluate({}, { jurisdictions: ['EU'] });
// report.findings[0].outcome === 'unknown'
// report.findings[0].missingFacts → ['organization.retentionPeriodDays']
```

## Development

Requires Node.js 22 or later and pnpm 12.

```sh
pnpm install
pnpm check      # format, lint, typecheck, tests with coverage, build
pnpm --filter @worldcheck/core gate   # Phase 1 exit gate against the built package
```

- [Evaluator specification](docs/architecture/evaluator.md)
- [Architecture decisions](docs/adr/README.md)
- JSON Schemas: [`packages/core/schemas/`](packages/core/schemas/)

## License

[Apache License 2.0](LICENSE)
