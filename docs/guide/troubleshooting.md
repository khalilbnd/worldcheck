---
description: The errors and surprising results WorldCheck users most often meet, what each one means and how to fix it.
---

# Troubleshooting

Every problem the CLI can explain is printed as `worldcheck: <message>` and
exits with code `2`, before anything is evaluated. Start with the message; the
sections below are grouped by the words it begins with.

## Configuration

### `worldcheck.config.json has N problem(s)`

```text
worldcheck: /work/worldcheck.config.json has 1 problem(s):
  - unknown key "x"
```

The config file is checked before anything else, and every problem is listed
at once. Unknown keys are errors, so a misspelled key cannot be silently
ignored. The keys are listed in [Configuration file](./configuration.md).

The CLI reads `worldcheck.config.json` from the current folder whenever it
exists, and says `Using <path>` when it does. Pass `--config` to use another
file.

### `Rule pack pins do not match`

```text
worldcheck: Rule pack pins do not match (packPins in the config):
  - gdpr: pinned to version 9.9.9, but 0.1.0 is loaded
```

`packPins` locks a pack to a version or digest, and the loaded pack differs,
usually after an upgrade. Run `worldcheck rules` to see the version and digest
of each loaded pack. Review what changed in the pack, then update the pin.

### `already exists; add --force to overwrite it`

`worldcheck init` does not replace an existing config. Add `--force` to
overwrite it.

## Input files

### `No input files`

```text
worldcheck: No input files. Give files, for example "worldcheck check customers.csv", or list "datasets" in worldcheck.config.json.
```

Name files on the command line, or list them under `datasets` in the config.

### `Input file … does not exist`

Paths on the command line are relative to the current folder. Paths in the
config file are relative to the config file's folder.

### `Cannot tell the format of …`

The format comes from the extension: `.csv`, `.tsv` or `.json`. For another
extension, list the file in the config with `"format": "csv"` or
`"format": "json"`.

### `Two datasets are named "…"`

A dataset is named after its file, without the extension, so
`2025/customers.csv` and `2026/customers.csv` clash. Name them explicitly:

```sh
npx worldcheck check old=2025/customers.csv new=2026/customers.csv
```

### A JSON file reads as one record, or not at all

A JSON input is read as an array of records; a top-level object counts as a
single record. When the records sit inside an object, point `--records-path`
(or `recordsPath`) at the array, for example `data.customers`. Parse errors
give a line and column, or a position, but never the text around them, so
that data does not leak into logs.

### CSV numbers are compared as text

CSV values are read as text unless you add `--infer-types` (or
`"inferTypes": true`), which reads plain numbers and `true`/`false` as values.
Declarative `type` and `range` checks then see numbers.

## Commands and flags

### `evaluate needs a jurisdiction`

`evaluate` runs jurisdiction packs, so it needs at least one `-j` code, or
`jurisdictions` in the config.

### `No rule pack covers …`

```text
worldcheck: No rule pack covers FR. Built-in packs cover: BR, DZ, EU, US-CA. Add your own with --pack.
```

Codes are matched exactly: the GDPR pack covers `EU`, not member states. For
another jurisdiction, write a pack and load it with `--pack`; see
[Rule packs](./rule-packs.md).

### Other messages

| Message                                                             | Fix                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `--timeout must be a whole number of milliseconds from 1 to 600000` | Give milliseconds, for example `--timeout 120000`                   |
| `--as-of must be a date, YYYY-MM-DD`                                | Give a real calendar date, for example `--as-of 2026-12-31`         |
| `SOURCE_DATE_EPOCH must be whole seconds since 1970`                | Unset it, or give an integer such as `1767225600`                   |
| `verify needs --audit-log <file>`                                   | `worldcheck verify report.json --audit-log audit.jsonl`             |
| `Audit log …: line N is not valid JSON`                             | The log was edited or truncated; each line must be one audit record |
| `Unknown command "…"`                                               | Run `worldcheck --help` for the seven commands                      |
| `Unknown option '--…'`                                              | Check the spelling against [Command line](./cli.md)                 |

## Surprising results

### Pack rules do not run

```text
Note: 11 draft rule(s) were not run. Add --include-draft to run them; their results are a starting point for review.
```

Every built-in jurisdiction pack is a draft, because no lawyer has reviewed it
yet, and draft rules run only when you ask. Add `--include-draft`, or
`"includeDraft": true`. Reports from draft rules say so.

### Many results are `unknown`

A rule gives <Outcome>unknown</Outcome> when it needs a fact you did not
supply, such as a retention period or a legal basis. The finding names the
fact it was missing. Add facts with `--facts facts.json` or `facts` in the
config; [Facts](./rule-packs.md#facts) lists the ones packs use. `unknown` is
never treated as `pass`.

### A rule reports `not_assessed` with `timeout`

The rule ran out of time. Each rule has one minute in the CLI and 10 seconds
in the library. Raise it with `--timeout 120000` or `"ruleTimeoutMs": 120000`.
A rule that times out is <Outcome>not_assessed</Outcome>, never `pass`.

### A rule reports `not_applicable`

The data has nothing for the rule to check. Quality and integrity rules find
fields by name, so `quality.email.format` looks for fields named like `email`
or `customer_email`. A field with another name is not checked. Write a
declarative rule for it instead; see [Data quality](./data-quality.md#declarative-rules).

### The exit code is `1`

The run worked, and a finding reached the `--fail-on` level: by default, any
`fail`. Use `--fail-on review` to also fail on review-required results, or
`--fail-on never` to always exit `0`. Read the report for the findings.

### `JavaScript heap out of memory`

WorldCheck holds a dataset in memory while it evaluates, at about 3 KiB per
row of 10 columns. Raise Node.js's heap limit:

```sh
NODE_OPTIONS=--max-old-space-size=8192 npx worldcheck check big.csv
```

See [Performance and limits](./benchmarks.md).

### `internal error`

`worldcheck: internal error: …` with exit code `3` is a bug in WorldCheck.
Please [open an issue](https://github.com/khalilbnd/worldcheck/issues/new)
with the command and a small input of made-up values that reproduces it.
