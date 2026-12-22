# Reading a report

Every run produces one report, in text, JSON or HTML. All three hold the same
information.

## The overall status

| Status              | Meaning                                                                               |
| ------------------- | ------------------------------------------------------------------------------------- |
| **PASS**            | Every rule that ran passed. Nothing more: it is not a statement of legal compliance.  |
| **FAIL**            | At least one rule failed.                                                             |
| **REVIEW REQUIRED** | Nothing failed, but some rules could not decide ("unknown"), so a person has to look. |
| **NOT ASSESSED**    | No applicable rule could be assessed, so nothing can be concluded.                    |

## The five outcomes

Each rule ends in exactly one outcome:

| Outcome                           | Meaning                           | Typical cause                                                                                   |
| --------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------- |
| <Outcome>pass</Outcome>           | The rule was assessed and passed. |                                                                                                 |
| <Outcome>fail</Outcome>           | The rule was assessed and failed. | Bad values, missing records, a fact that does not meet the rule.                                |
| <Outcome>unknown</Outcome>        | The rule could not decide.        | A fact it needs was not supplied; the report names it under **Missing**.                        |
| <Outcome>not_assessed</Outcome>   | The rule did not run.             | It is a draft and drafts were not included; it errored or timed out; its settings were invalid. |
| <Outcome>not_applicable</Outcome> | The rule does not apply.          | Another jurisdiction, or no field of the kind it checks.                                        |

Missing information never becomes a pass. If a rule needs to know your
retention period and you have not said, the rule is "unknown" until you do.

## A finding

```text
  [high] privacy.payment-cards.unmasked  No full payment card numbers are stored
      1 full payment card number was found.
      · customers › record 2 › card_number — value ****1111 — full card number [pii.payment-card, confidence 0.95]
      Fix: Do not store full card numbers; keep a payment provider token or the last four digits instead.
```

- `[high]`: severity, from `info` to `critical`.
- `privacy.payment-cards.unmasked`: the rule id. `npx worldcheck rules` lists them all.
- The message says what was found.
- Each `·` line is evidence: dataset › record number (counting from 0) ›
  field path, then the **masked** value and a note. Reports never contain raw
  values. Where detection is a guess, the confidence is shown.
- `Fix:` how to resolve a failure.
- Jurisdiction rules add `Source:` lines with the law and article, for example
  `gdpr Art. 6(1)`, and `Rule status: draft` until the rule is reviewed.

## The header

```text
Generated 2026-12-21T09:00:00.000Z · as of 2026-12-21 · @worldcheck/core 1.0.0-rc.2
Context: jurisdictions EU · 3 facts provided
Inputs: customers (csv, 4 records, sha256:5c10e1a3e213…)
Rule packs: gdpr@0.1.0
```

- **as of**: the reference date for date-dependent rules (`--as-of`).
- **Context**: jurisdictions and how many facts were supplied. Fact values are
  not shown.
- **Inputs**: each dataset with a SHA-256 fingerprint of its records. The
  same records always give the same fingerprint, so you can tell whether two
  reports looked at the same data.
- **Rule packs**: the packs and versions used.

## JSON

`-o report.json` writes the full report. Its structure is described by the
JSON Schema in
[`packages/core/schemas`](../../packages/core/schemas/). The main fields are
`status`, `summary`, `findings` (one per rule, sorted by rule id), `inputs`,
`context`, `rulesets`, `engine` and `disclaimer`.

The same data, rules and engine version always give the same JSON, apart from
`generatedAt`. Fix that too with `SOURCE_DATE_EPOCH`; see
[reproducible reports](./cli.md#reproducible-reports).

## HTML

`-o report.html` writes one self-contained page. It has no scripts, loads
nothing from the network (a Content-Security-Policy forbids it), and prints
cleanly. Failed and unknown findings are open; passed ones are folded.
