# Checking data the way you check code

_Draft launch post for WorldCheck 1.0.0-rc.1. Not published._

Most teams lint their code on every pull request, but the data that flows through their systems gets checked by hand, if at all. A customer export with duplicate ids, a CSV where the email column holds phone numbers, a notes field full of card numbers: these turn up in production, in audits, or in a breach report.

WorldCheck is an open-source engine that checks JSON and CSV data against rules and explains every result. It runs in your terminal, in CI, or inside your application:

```sh
npx worldcheck check customers.csv
```

```text
WorldCheck report: FAIL
...
FAILED (6)
  [high] privacy.payment-cards.unmasked  No full payment card numbers are stored
      1 full payment card number was found.
      · customers › record 2 › card_number — value ****1111 — full card number
  [high] quality.ids.unique  Identifiers are unique
      · customers › record 3 › customer_id — value **** — same value as record 1
  ...
UNKNOWN (could not be decided) (3)
  [medium] privacy.retention.period  Personal data is not kept longer than the retention period
      Required fact was not supplied: privacy.retentionDays
```

## What makes it different

**It never turns a technical check into a legal verdict.** Every rule gives one of five outcomes: `pass`, `fail`, `unknown`, `not_assessed` or `not_applicable`. If a rule needs to know your retention period and you didn't say, the answer is `unknown`, not `pass`. Every report says plainly that it is not legal advice.

**Reports don't leak the data they describe.** Findings point at field paths and show masked values like `****1111`. You can attach a report to a ticket without attaching your customers.

**Results are reproducible.** The same data, rules and versions give a byte-identical report, and audit records chain report hashes so you can show a report wasn't changed later. (They prove the record is intact, not that the data is true; the docs are careful about that.)

**Rules are data, not code.** Rule packs are JSON with citations to their sources. WorldCheck never runs code from a pack, has no network access, no telemetry, and limits everything an untrusted file could use to exhaust it.

## Jurisdiction packs, honestly labelled

WorldCheck ships packs for the GDPR and for Algeria's Law 18-07 on personal data, with skeletons for California and Brazil. The same facts file can be evaluated for each jurisdiction, and each finding cites its article. They are **drafts**: no lawyer has reviewed them yet, so they run only when you ask for drafts, and every result says so. If you know one of these laws, a review is the most useful contribution you could make.

## Try it

- Five-minute start: [Get started](https://github.com/khalilbnd/worldcheck/blob/main/docs/guide/getting-started.md)
- Ten small rules waiting for a first contributor: the `good first rule` label
- Source, under Apache 2.0: github.com/khalilbnd/worldcheck

This is a release candidate. Tell us what breaks.
