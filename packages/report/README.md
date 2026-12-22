# @worldcheck/report

Self-contained HTML reports and chained audit records for [WorldCheck](https://www.npmjs.com/package/@worldcheck/core) reports.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

## Install

```sh
npm install @worldcheck/core@next @worldcheck/report@next
```

## HTML reports

```ts
import { writeFileSync } from 'node:fs';
import { formatReportHtml } from '@worldcheck/report';

const html = formatReportHtml(report, { title: 'Customer data', maxEvidence: 20 });
writeFileSync('report.html', html);
```

The file stands alone: styles are inline, and there are no scripts and no external resources. A Content Security Policy blocks every network load, so it is safe to attach to a ticket or open offline. Every value from the report is HTML-escaped. Like every WorldCheck report, it shows field paths and masked values, never raw values, and it carries the disclaimer.

## Audit records

An audit record ties a report to a SHA-256 hash, plus the versions and inputs that produced it. Records can be chained, so removing or editing an earlier record breaks the chain.

```ts
import { createAuditRecord, verifyAuditRecord, verifyAuditChain } from '@worldcheck/report';

const first = createAuditRecord(report);
const second = createAuditRecord(nextReport, { previous: first });

verifyAuditRecord(second, nextReport); // { ok: true, problems: [] }
verifyAuditChain([first, second]); // { ok: true, problems: [] }
```

A record holds:

- `reportHash`: the SHA-256 of the report's canonical JSON;
- the engine version, each rule's version, and each rule pack's version and digest;
- for each dataset, its name, record count and fingerprint;
- a hash of the context (facts are hashed, never stored), the as-of date, the overall status and the outcome counts;
- `previousRecordHash` and its own `recordHash`, for chaining;
- this statement, word for word:

> This record proves that the report with the hash below has not been changed since the record was made, and identifies the engine, rules, packs and input data used. It does not prove that the input data is true, that events happened as recorded, or that any law is complied with.

The command line ([`@worldcheck/cli`](https://www.npmjs.com/package/@worldcheck/cli)) appends records to a JSON Lines file with `--audit-log`, and checks them with `worldcheck verify`.

## API

- `formatReportHtml(report, options?)`: options `title`, `maxEvidence`.
- `createAuditRecord(report, options?)`: options `previous` (the record to chain to) and `packDigests`.
- `verifyAuditRecord(record, report?)`: checks the record's own hash and, when given, that the report matches.
- `verifyAuditChain(records)`: checks every record and every link of the chain.
- `reportHash(report)`, `AUDIT_STATEMENT`.
- Types: `AuditRecord`, `AuditVerification`, `CreateAuditOptions`, `HtmlReportOptions`.

## License

Apache-2.0
