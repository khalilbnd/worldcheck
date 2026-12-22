# @worldcheck/cli

The `worldcheck` command. It checks data files against quality, privacy, integrity and jurisdiction rules, and writes explainable reports as text, JSON or self-contained HTML. Everything runs locally; it makes no network requests and sends no telemetry.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification. The jurisdiction packs are drafts until a qualified person reviews them.

## Install

```sh
npm install --save-dev @worldcheck/cli@next
```

Node.js 22.12 or later. The package brings in all the other WorldCheck packages it needs.

## Quick start

```sh
npx worldcheck check customers.csv                    # quality, privacy and integrity rules
npx worldcheck check customers.csv -o report.html     # self-contained HTML report
npx worldcheck check customers=customers.csv orders=orders.json   # several datasets, named
npx worldcheck evaluate -j EU customers.csv --facts facts.json --include-draft
```

Files ending in `.csv`, `.tsv` and `.json` are read. A file is given as `path` or `name=path`; the name is what rules and reports call the dataset.

## Commands

| Command                                              | Does                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `worldcheck init`                                    | Writes a starter `worldcheck.config.json`.                                            |
| `worldcheck validate [files...]`                     | Checks the config, rules, packs and input files; evaluates nothing.                   |
| `worldcheck check [files...]`                        | Runs the quality, privacy and integrity rules. `-d` limits it to some domains.        |
| `worldcheck evaluate -j <code> [files...]`           | Runs the rule packs for a jurisdiction: `EU`, `DZ`, `US-CA` or `BR`.                  |
| `worldcheck report <report.json>`                    | Turns a saved JSON report into text or HTML.                                          |
| `worldcheck verify <report.json> --audit-log <file>` | Checks a report against its audit record.                                             |
| `worldcheck rules`                                   | Lists the rules `check` and `evaluate` would use, and each pack's version and digest. |

## Options

| Option                         | Meaning                                                                   |
| ------------------------------ | ------------------------------------------------------------------------- |
| `-c, --config <file>`          | Config file (default: `./worldcheck.config.json` if present)              |
| `-d, --domain <name>`          | `check`: only this domain (repeatable): `quality`, `privacy`, `integrity` |
| `-j, --jurisdiction <code>`    | `evaluate`: jurisdiction code (repeatable)                                |
| `--rules <file>`               | Extra declarative rules, a JSON file (repeatable)                         |
| `--pack <folder>`              | Extra rule pack folder (repeatable)                                       |
| `--facts <file>`               | Facts about the organization, a JSON object                               |
| `--as-of <YYYY-MM-DD>`         | Reference date                                                            |
| `--include-draft`              | Also run rules that are still drafts (all jurisdiction packs are)         |
| `-f, --format <fmt>`           | `text`, `json` or `html` (default: from `--out`, else `text`)             |
| `-o, --out <file>`             | Write the report to a file instead of the terminal                        |
| `--title <text>`               | HTML report title                                                         |
| `--audit-log <file>`           | Append a chained audit record (JSON Lines) for this report                |
| `--fail-on <level>`            | `fail` (default), `review` (fail or review required) or `never`           |
| `--timeout <ms>`               | Time limit per rule (default 60000, at most 600000)                       |
| `--records-path <path>`        | JSON input: where the records are, such as `data.customers`               |
| `--delimiter <char>`           | CSV input: field separator                                                |
| `--infer-types`                | CSV input: read numbers and `true`/`false` as values                      |
| `--force`                      | `init`: overwrite an existing config                                      |
| `-h, --help` / `-v, --version` | Help / version                                                            |

## Exit codes

| Code | Meaning                                          |
| ---- | ------------------------------------------------ |
| 0    | No findings reached `--fail-on`                  |
| 1    | Findings reached `--fail-on`, or `verify` failed |
| 2    | Usage or input error                             |
| 3    | Internal error                                   |

In CI, `worldcheck check data.csv` fails the job on any failed rule. Use `--fail-on review` to also fail when results are unknown, or `--fail-on never` to only report. Set `SOURCE_DATE_EPOCH` to fix the report's timestamp, so the same input gives a byte-identical report.

## Config file

`worldcheck init` writes:

```json
{
  "datasets": [{ "name": "customers", "path": "customers.csv" }],
  "domains": ["quality", "privacy", "integrity"],
  "jurisdictions": ["EU"],
  "includeDraft": false,
  "facts": {},
  "report": { "format": "html", "out": "worldcheck-report.html" },
  "failOn": "fail"
}
```

With a config file, `worldcheck check` and `worldcheck evaluate` need no arguments. Command-line options override the file. Other keys:

| Key                             | Meaning                                                                                                                                                                 |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `datasets`                      | Input files. Each has `path`, and optionally `name`, `format` (`csv` or `json`), `recordsPath` (JSON), `delimiter` and `inferTypes` (CSV).                              |
| `rules`, `packs`                | Files of declarative rules, and folders of extra rule packs.                                                                                                            |
| `facts`                         | Facts about the organization: an object, or a path to a JSON file. The fact names are listed in [`@worldcheck/packs`](https://www.npmjs.com/package/@worldcheck/packs). |
| `industry`, `purpose`, `asOf`   | Context recorded in the report. `asOf` defaults to today (UTC).                                                                                                         |
| `report`                        | `format` (`text`, `json`, `html`), `out` (file) and `title`.                                                                                                            |
| `auditLog`                      | File to append an audit record to on every run.                                                                                                                         |
| `ruleTimeoutMs`                 | Time limit per rule, in milliseconds.                                                                                                                                   |
| `packPins`                      | Locks rule packs to a version and digest, such as `{ "gdpr": { "version": "0.1.0", "digest": "sha256:…" } }`. `worldcheck rules` prints the digests.                    |
| `quality.missingValueThreshold` | Share of records (0 to 1) that may lack a value before `quality.fields.missing-values` fails. Default 0.2.                                                              |

## A report

`worldcheck check customers.csv -d quality` on a three-row file with a bad email, a bad country code and a repeated id:

```
WorldCheck report: FAIL
Generated 2026-12-22T10:40:00.000Z · as of 2026-12-22 · @worldcheck/core 1.0.0-rc.1
Context: 0 facts provided
Inputs: customers (csv, 3 records, sha256:e4ca0039c4a0…)

At least one check failed. See the failed findings and their remediation.

19 rules: 10 passed, 3 failed, 0 unknown, 0 not assessed, 6 not applicable
Failures by severity: low 1, medium 1, high 1

FAILED (3)
  [low] quality.country.codes  Country codes are ISO 3166-1 alpha-2
      1 of 3 values fail: country codes are iso 3166-1 alpha-2 (country).
      · customers › record 1 › country — value **** — not an ISO 3166-1 alpha-2 code
      Fix: Use upper-case ISO 3166-1 alpha-2 codes.
  [medium] quality.email.format  Email addresses are well formed
      1 of 3 values fail: email addresses are well formed (email).
      · customers › record 1 › email — value n***l — not a valid email address
      Fix: Correct or remove the malformed addresses.
  [high] quality.ids.unique  Identifiers are unique
      1 of 3 records fail: identifiers must be unique.
      · customers › record 2 › id — value **** — same value as record 1
      Fix: Give every record its own identifier.
...
```

Reports show field paths and masked values, never raw values. With `evaluate`, a fact you didn't supply gives `unknown`, naming the fact, never `pass`.

## From code

Everything the command does is available as a library; see [`@worldcheck/core`](https://www.npmjs.com/package/@worldcheck/core). The CLI's own entry point, `main(argv, io)`, is exported too but is **experimental**. The stable exports are `loadConfig`, `parseConfig`, `CONFIG_FILE_NAME`, `STARTER_CONFIG`, `EXIT`, `HELP` and `UsageError`.

## License

Apache-2.0
