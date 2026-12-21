# Configuration file

`worldcheck.config.json` keeps the settings of a project in one place, so that
`npx worldcheck check` needs no arguments. `npx worldcheck init` writes a
starter file. The tool uses `./worldcheck.config.json` when it exists, or the
file given with `-c`.

Every key is optional. Paths are relative to the config file's folder.
Command-line flags override the file. An unknown key is an error, so a typo is
reported instead of ignored.

```json
{
  "datasets": [
    { "name": "customers", "path": "data/customers.csv" },
    { "name": "orders", "path": "data/orders.json", "recordsPath": "items" }
  ],
  "domains": ["quality", "privacy", "integrity"],
  "rules": ["rules/acme.json"],
  "jurisdictions": ["EU"],
  "packs": [],
  "includeDraft": false,
  "facts": "facts.json",
  "industry": "retail",
  "purpose": "customer-management",
  "report": { "format": "html", "out": "worldcheck-report.html", "title": "Customer data" },
  "auditLog": "audit.jsonl",
  "failOn": "fail",
  "quality": { "missingValueThreshold": 0.2 }
}
```

| Key                             | Meaning                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `datasets`                      | Input files. Each has `path`, and optionally `name`, `format` (`csv` or `json`), `recordsPath` (JSON), `delimiter` and `inferTypes` (CSV). |
| `domains`                       | `check` runs only these domains. Default: all.                                                                                             |
| `rules`                         | Files of declarative rules.                                                                                                                |
| `jurisdictions`                 | Jurisdiction codes for `evaluate`.                                                                                                         |
| `packs`                         | Folders of extra rule packs.                                                                                                               |
| `includeDraft`                  | Run draft rules. Default `false`.                                                                                                          |
| `facts`                         | Facts about the organization: an object, or a path to a JSON file.                                                                         |
| `industry`, `purpose`           | Context recorded in the report; rules can depend on them.                                                                                  |
| `asOf`                          | Reference date, `YYYY-MM-DD`. Default: today (UTC).                                                                                        |
| `report`                        | `format` (`text`, `json`, `html`), `out` (file) and `title`.                                                                               |
| `auditLog`                      | File to append an [audit record](./audit.md) to on every run.                                                                              |
| `failOn`                        | `fail`, `review` or `never`; see [exit codes](./cli.md#exit-codes).                                                                        |
| `quality.missingValueThreshold` | Share of records (0 to 1) that may lack a value before `quality.fields.missing-values` fails. Default 0.2.                                 |

## Facts

Facts are what WorldCheck cannot see in the data: the lawful basis you rely on,
how long you keep records, whether data is encrypted at rest. They use one
shared vocabulary across all jurisdictions, so the same `facts.json` can be
evaluated for the EU and for Algeria. The keys each rule needs are listed in
the [rule pack](./rule-packs.md#facts) READMEs, and reports name every missing
fact.

Reports record which facts were supplied, never their values.
