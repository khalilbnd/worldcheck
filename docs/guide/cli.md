# Command line

```sh
npx worldcheck <command> [files...] [options]
```

The command line tool is the `@worldcheck/cli` package. It reads files from
your disk and writes reports to your terminal or to files. It makes no network
requests.

## Commands

| Command                                   | What it does                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `init`                                    | Writes a starter [`worldcheck.config.json`](./configuration.md).                        |
| `validate [files...]`                     | Reads the config, rules, packs and input files and reports problems. Evaluates nothing. |
| `check [files...]`                        | Runs the built-in data quality, privacy and integrity rules, plus your own rules.       |
| `evaluate -j <code> [files...]`           | Runs the rule packs for a jurisdiction: `EU`, `DZ`, `US-CA` or `BR`.                    |
| `report <report.json>`                    | Turns a saved JSON report into text or HTML.                                            |
| `verify [report.json] --audit-log <file>` | Checks an audit log, and that a report matches its record.                              |
| `rules`                                   | Lists the rules that `check` and `evaluate` would use.                                  |

### Input files

Give each file as `path` or `name=path`. The name is what rules and reports
call the dataset; without one, it is the file name without its extension
(`customers.csv` becomes `customers`).

- `.csv`: comma-separated, read as a stream. Every value stays text unless you
  add `--infer-types`. Use `--delimiter ";"` for other separators.
- `.tsv`: tab-separated.
- `.json`: an array of objects, or an object holding one. Use
  `--records-path data.customers` to say where the array is.

Without files, the `datasets` of the config file are used.

### check

```sh
npx worldcheck check customers.csv orders.csv
npx worldcheck check customers.csv -d privacy          # one domain
npx worldcheck check customers.csv --rules my-rules.json
```

`-d` / `--domain` can be repeated: `quality`, `privacy`, `integrity`, or the
domain of your own rules. `--rules` adds a JSON file of
[declarative rules](./data-quality.md#declarative-rules).

### evaluate

```sh
npx worldcheck evaluate -j EU customers.csv --facts facts.json --include-draft
npx worldcheck evaluate -j DZ customers.csv --facts facts.json --include-draft
```

Only the packs that cover the jurisdiction run. Jurisdiction rules mostly
depend on [facts](./rule-packs.md#facts) about your organization, supplied with
`--facts`; a fact you leave out makes its rule "unknown", never a pass.

All built-in packs are drafts that no qualified person has reviewed yet. They
run only with `--include-draft`. Without it, the report lists them as "not
assessed", and the tool tells you how many were skipped. Add your own packs
with `--pack <folder>`; see [Rule packs](./rule-packs.md).

### report

```sh
npx worldcheck report report.json -o report.html
npx worldcheck report report.json                     # text to the terminal
```

### verify

```sh
npx worldcheck check customers.csv -o report.json --audit-log audit.jsonl
npx worldcheck verify report.json --audit-log audit.jsonl
```

See [Audit records](./audit.md) for what this proves, and what it does not.

## Options

| Option                      | Meaning                                                                     |
| --------------------------- | --------------------------------------------------------------------------- |
| `-c, --config <file>`       | Config file. Default: `./worldcheck.config.json` if it exists.              |
| `-d, --domain <name>`       | `check`: only this domain. Repeatable.                                      |
| `-j, --jurisdiction <code>` | `evaluate`: jurisdiction code. Repeatable.                                  |
| `--rules <file>`            | Extra declarative rules. Repeatable.                                        |
| `--pack <folder>`           | Extra rule pack. Repeatable.                                                |
| `--facts <file>`            | Facts about the organization, a JSON object.                                |
| `--as-of <YYYY-MM-DD>`      | Reference date for date-dependent rules. Default: today (UTC).              |
| `--include-draft`           | Also run rules whose status is draft.                                       |
| `-f, --format <fmt>`        | `text`, `json` or `html`. Default: from the `--out` extension, else `text`. |
| `-o, --out <file>`          | Write the report to a file.                                                 |
| `--title <text>`            | Title of the HTML report.                                                   |
| `--audit-log <file>`        | Append a chained [audit record](./audit.md) for the report.                 |
| `--fail-on <level>`         | Which result makes the exit code 1: `fail` (default), `review` or `never`.  |
| `--timeout <ms>`            | Time limit per rule. Default 60000 (one minute), at most 600000.            |
| `--records-path <path>`     | JSON input: where the records are.                                          |
| `--delimiter <char>`        | CSV input: field separator.                                                 |
| `--infer-types`             | CSV input: read plain numbers and `true`/`false` as values.                 |
| `--force`                   | `init`: overwrite an existing config.                                       |
| `-h, --help`                | Show help.                                                                  |
| `-v, --version`             | Show the version.                                                           |

Flags override the config file. `--rules` and `--pack` add to the lists in the
config file instead of replacing them.

## Exit codes

| Code | Meaning                                                                             |
| ---- | ----------------------------------------------------------------------------------- |
| `0`  | The run finished and nothing reached the `--fail-on` level.                         |
| `1`  | Findings reached the `--fail-on` level, or `verify` found a problem.                |
| `2`  | Usage, configuration or input error. Nothing was evaluated.                         |
| `3`  | Internal error. Please [report it](https://github.com/khalilbnd/worldcheck/issues). |

With `--fail-on fail` (the default), only a failed rule gives `1`. With
`--fail-on review`, a report that needs review (some rule is "unknown" or
nothing could be assessed) also gives `1`. With `--fail-on never`, the exit
code is `0` whenever a report was produced.

## In CI

```yaml
# .github/workflows/data.yml
- run: npx worldcheck check data/customers.csv -o worldcheck-report.html --fail-on fail
- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: worldcheck-report
    path: worldcheck-report.html
```

## Reproducible reports

A report holds the time it was made. To get byte-identical reports from the
same input, set the [`SOURCE_DATE_EPOCH`](https://reproducible-builds.org/specs/source-date-epoch/)
environment variable to a fixed number of seconds since 1970:

```sh
SOURCE_DATE_EPOCH=1798448400 npx worldcheck check customers.csv -o report.json
```
