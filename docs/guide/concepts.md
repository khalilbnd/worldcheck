---
description: The model behind WorldCheck - datasets, rules, context and facts, outcomes, findings, evidence and reports - in one page.
---

# Concepts

Every run takes the same three inputs and produces one report. This page names
the parts; the linked pages go into each.

```text
datasets ─┐
context  ─┼─▶  engine runs the selected rules  ─▶  report: one finding per rule
rules    ─┘
```

## Datasets and records

A **dataset** is a name plus a list of **records**, each a JSON object. The
name is how rules and reports refer to it: `customers.csv` becomes
`customers`. The input functions `csvDataset` and `jsonDataset` return frozen,
null-prototype records, so nothing in the input can reach `Object.prototype`.

Fields are addressed with one path syntax, such as `email`, `address.city`,
`items[*].sku` or `["first name"]`. See [field paths](./data-quality.md#field-paths).

## Rules

A **rule** checks one thing and has metadata that every report repeats:

| Field        | Example                                     | Meaning                                                  |
| ------------ | ------------------------------------------- | -------------------------------------------------------- |
| `id`         | `quality.email.format`                      | Lower-case, dot-separated; stable across versions        |
| `version`    | `1.0.0`                                     | The rule's own semantic version                          |
| `domain`     | `quality`                                   | `quality`, `privacy`, `integrity` or your own            |
| `severity`   | `high`                                      | `info`, `low`, `medium`, `high` or `critical`            |
| `status`     | `approved`                                  | Lifecycle: `draft`, `reviewed`, `approved`, `deprecated` |
| `references` | `{ source: 'gdpr', citation: 'Art. 6(1)' }` | The legal or technical source the rule rests on          |

A rule is one of two kinds:

- **Declarative**: a `check` object of data, such as
  `{ "type": "required", "dataset": "customers", "field": "email" }`. Safe to
  load from files you did not write. See [declarative rules](./data-quality.md#declarative-rules).
- **Code**: an `evaluate(ctx)` function in TypeScript. Only load these from
  packages you trust.

All rules live in a **registry**. Rules with `status: 'draft'` do not run
unless you ask for drafts, and `deprecated` rules do not run unless you ask for
them.

## Context and facts

The **context** says what the data alone cannot:

- `jurisdictions`, `industry` and `purpose`, which decide whether a rule
  applies;
- `facts`: statements about your organization, such as
  `privacy.retentionDays: 730` or `security.encryptionAtRest: true`;
- `asOf`: the reference date for date-dependent rules;
- `pins`: exact engine, rule and rule pack versions.

A rule that needs a fact lists it in `requires.facts`. When the fact is
missing, the rule does not guess: its outcome is `unknown`, and the report names
the fact. Reports record which facts were supplied, never their values. The
shared vocabulary of facts is listed under [Rule packs](./rule-packs.md#facts).

## Outcomes

Each rule ends in exactly one outcome:

| Outcome                           | Meaning                                                 |
| --------------------------------- | ------------------------------------------------------- |
| <Outcome>pass</Outcome>           | The rule ran and its technical condition holds.         |
| <Outcome>fail</Outcome>           | The rule ran and its technical condition does not hold. |
| <Outcome>unknown</Outcome>        | The rule could not decide, usually for a missing fact.  |
| <Outcome>not_assessed</Outcome>   | The rule did not run, or did not finish.                |
| <Outcome>not_applicable</Outcome> | The rule does not apply to this context or date.        |

When the engine rather than the rule decided, the finding carries a **reason
code**, such as `missing_context`, `out_of_scope`, `excluded_draft` or
`timeout`. The [evaluator specification](../architecture/evaluator.md) gives the
order in which the engine checks lifecycle, dates, applicability, prerequisites
and facts before running a rule.

## Findings and evidence

A **finding** is one rule's result in one run: the rule id and version, its
outcome, a message, the reason code if any, missing facts, references and a
remediation.

**Evidence** points at where in the data a finding comes from: dataset, record
number (counting from 0), field path, a **masked** value and a note. Heuristic
detections add a confidence from 0 to 1. Reports never contain raw values.

```text
· customers › record 2 › card_number — value ****1111 — full card number [pii.payment-card, confidence 0.95]
```

## Reports

A **report** holds one finding per selected rule, a summary of counts, the
overall status, the engine version, the context summary, a SHA-256 fingerprint
of every input dataset and a fixed disclaimer. It can be written as text, JSON
or self-contained HTML. The overall status is:

| Status            | When                                                       |
| ----------------- | ---------------------------------------------------------- |
| `fail`            | At least one finding failed.                               |
| `review_required` | Nothing failed, but something is unknown or could not run. |
| `pass`            | Nothing above, and at least one finding passed.            |
| `not_assessed`    | Nothing was assessed.                                      |

The same input, context, options and versions give byte-identical reports,
apart from the time they were made. [Reading a report](./reports.md) explains
every part.

## Rule packs

A **rule pack** is a versioned, sealed set of declarative rules for one legal
or policy text, with the sources its rules cite and tests that fix their
behavior. Packs are data, never code, and are hash-checked when loaded. See
[Rule packs](./rule-packs.md).

## Audit records

An **audit record** is a small JSON document made with a report. Chained in a
log, records let anyone check later that a report was not changed, and which
engine, rules, packs and inputs produced it. They prove integrity, not truth.
See [Audit records](./audit.md).
