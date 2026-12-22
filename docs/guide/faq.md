---
description: Short answers to common questions about WorldCheck - legal compliance, privacy, browsers, large files and stability.
---

# FAQ

## Does a `pass` mean my data is compliant?

No. Outcomes are technical evaluations of data against rules. A
<Outcome>pass</Outcome> means only that the checks that ran passed. Every
report says it is not legal advice, not a compliance determination and not a
certification. The built-in jurisdiction packs are drafts that no lawyer has
reviewed yet.

## Does WorldCheck send my data anywhere?

No. It has no server, no account, no telemetry and no network access. JSON
Schemas that point outside themselves are refused, so even a schema cannot
make it fetch something. See [Security](./security.md).

## Can personal data end up in a report?

Reports carry field paths and masked values, such as `a***@***.com`, and never
raw values. There is no option to include them. Rule error messages are hidden
unless you set `exposeErrorMessages`. To share a sample of a dataset itself,
mask it first with [`maskDataset`](../api/privacy.md#maskdataset).

## Why are so many results `unknown`?

Some rules need to know things the data cannot show, such as how long you keep
records or your legal basis for processing. Without that fact a rule says
<Outcome>unknown</Outcome> rather than guess. Supply facts in a JSON file with
`--facts`. See [Concepts](./concepts.md#context-and-facts).

## Why didn't the jurisdiction rules run?

They are drafts, and drafts run only with `--include-draft`. See
[Troubleshooting](./troubleshooting.md#pack-rules-do-not-run).

## Which jurisdictions are covered?

Four draft packs: the EU GDPR (`EU`, partial), Algeria's Law 18-07 (`DZ`,
partial), the California CCPA (`US-CA`, skeleton) and Brazil's LGPD (`BR`,
skeleton). You can write your own; see [Rule packs](./rule-packs.md).

## Does it run in the browser?

The libraries do: `core`, `quality`, `privacy`, `integrity`, `packs` and
`report` use no Node.js APIs, and CI bundles them for the browser and runs the
result. The CLI and `@worldcheck/packs/node` need Node.js. See
[Installation](./installation.md#browsers).

## How large a file can it check?

Up to 5,000,000 records per dataset and 256 MiB per JSON file. A full check
of one million rows of 10 columns took 36.5 seconds and 3.1 GiB of memory on a
6-core desktop. See [Performance and limits](./benchmarks.md).

## Will the same data give the same report?

Yes. There is no randomness and no dependence on rule order or timing. The
same data, rules and engine version give the same JSON apart from its
timestamp, and `SOURCE_DATE_EPOCH` fixes that too. Pin rule versions and rule
packs to keep results the same across upgrades. See
[Reproducible reports](./cli.md#reproducible-reports).

## Can I write my own rules?

Yes, three ways: declarative rules in JSON, which need no code
([Data quality](./data-quality.md#declarative-rules)); rule packs, which group
declarative rules with sources and tests ([Rule packs](./rule-packs.md)); and
TypeScript rules for anything else ([Library usage](./library.md)).

## Is the API stable?

The report format, rule formats, CLI flags, exit codes and config keys are
stable from 1.0.0, as are the package exports, except those marked
experimental. See [API stability](./api-stability.md).

## What license is it under?

Apache 2.0.
