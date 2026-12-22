# Audit records

An audit record is a small JSON document made when a report is produced. It
lets anyone check later that the report has not been changed, and which
engine, rules, packs and input data produced it.

```sh
npx worldcheck check customers.csv -o report.json --audit-log audit.jsonl
npx worldcheck verify report.json --audit-log audit.jsonl
```

```text
Verified: 1 audit record(s) intact and chained; the report matches its record.
```

## What a record holds

```json
{
  "auditVersion": "1.0",
  "createdAt": "2026-12-21T09:00:00.000Z",
  "reportHash": "sha256:…",
  "engine": { "name": "@worldcheck/core", "version": "1.0.0-rc.2" },
  "asOf": "2026-12-21",
  "status": "fail",
  "outcomes": { "pass": 12, "fail": 6, "unknown": 3, "not_assessed": 0, "not_applicable": 10 },
  "inputs": [{ "dataset": "customers", "records": 4, "fingerprint": "sha256:…" }],
  "rules": { "quality.ids.unique": "1.0.0", "…": "…" },
  "rulesets": { "gdpr": { "version": "0.1.0", "digest": "sha256:…" } },
  "contextHash": "sha256:…",
  "previousRecordHash": "sha256:…",
  "statement": "This record proves that the report …",
  "recordHash": "sha256:…"
}
```

- `reportHash`: SHA-256 of the whole report in canonical JSON.
- `inputs`: each dataset's fingerprint, so a record shows which data was
  checked without containing it.
- `rules`, `rulesets`: the exact rule versions and pack digests used.
- `previousRecordHash`: links each record to the one before it in the log.
  Removing, inserting or reordering a record breaks the chain.
- `recordHash`: SHA-256 of the record itself, so changing any field shows.

The log is a [JSON Lines](https://jsonlines.org/) file: one record per line,
appended on every run that has `--audit-log` (or `auditLog` in the config).

## What it proves, and what it does not

::: warning Integrity, not truth
An audit record proves that **the report has not been changed since the
record was made**, and identifies the engine, rules, packs and input data that
produced it.

It does **not** prove that the input data is true or complete, that events
happened as the data says, or that any law is complied with. A report of a
fabricated file gets a perfectly valid audit record.
:::

Anyone who can rewrite both the report and the whole log can also forge a
consistent chain. If that matters, keep the log where it cannot be rewritten:
write-once storage, a signed git commit, or an external timestamping service.

## From code

```ts
import { createAuditRecord, verifyAuditRecord, verifyAuditChain } from '@worldcheck/report';

const record = createAuditRecord(report, { previous: lastRecord });
verifyAuditRecord(record, report); // { ok: true, problems: [] }
verifyAuditChain(allRecords);
```
