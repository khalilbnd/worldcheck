---
description: Reference for @worldcheck/report - self-contained HTML reports and chained audit records.
---

# @worldcheck/report

Self-contained HTML reports and chained audit records. Depends only on
`@worldcheck/core`, and uses no Node.js APIs.

```ts
import { createAuditRecord, formatReportHtml, verifyAuditRecord } from '@worldcheck/report';
```

## `formatReportHtml()`

```ts
function formatReportHtml(report: EvaluationReport, options?: HtmlReportOptions): string;

interface HtmlReportOptions {
  title?: string; // default 'WorldCheck report'
  maxEvidence?: number; // evidence rows per finding, default 50
}
```

Renders one HTML document with its styles inline. It contains no scripts and
loads nothing from the network; a Content-Security-Policy forbids both. Every
value is escaped and links are limited to `http(s)`. Failed and unknown
findings are open; passed ones are folded. It prints cleanly.

```ts
import { writeFileSync } from 'node:fs';

writeFileSync('report.html', formatReportHtml(report, { title: 'Customer data' }));
```

## Audit records

An audit record proves that a report has not changed since the record was made,
and names the engine, rules, packs and inputs that produced it. It does not
prove that the data is true. See [Audit records](../guide/audit.md) for what a
record holds and what it can and cannot show.

### `createAuditRecord()`

```ts
function createAuditRecord(report: EvaluationReport, options?: CreateAuditOptions): AuditRecord;

interface CreateAuditOptions {
  packDigests?: Readonly<Record<string, string>>; // for example { gdpr: pack.digest }
  previous?: AuditRecord; // the last record of the log, to chain to
}
```

**Returns** an `AuditRecord` with `auditVersion`, `createdAt`, `reportHash`,
`engine`, `asOf`, `status`, `outcomes`, `inputs`, `rules`, `rulesets`,
`contextHash`, `previousRecordHash` (when chained), `statement` and
`recordHash`.

```ts
const first = createAuditRecord(report, { packDigests: { gdpr: gdpr.digest } });
const second = createAuditRecord(nextReport, { previous: first });
```

Append records to a [JSON Lines](https://jsonlines.org/) file, one per line,
as `worldcheck --audit-log` does.

### `verifyAuditRecord()`

```ts
function verifyAuditRecord(record: AuditRecord, report?: EvaluationReport): AuditVerification;

interface AuditVerification {
  ok: boolean;
  problems: string[];
}
```

Checks that a record is intact and, when a report is given, that it belongs to
that exact report.

```ts
verifyAuditRecord(first, report); // { ok: true, problems: [] }
```

### `verifyAuditChain()`

```ts
function verifyAuditChain(records: readonly AuditRecord[]): AuditVerification;
```

Checks every record of a log and the links between them, in order. Removing,
inserting or reordering a record breaks the chain:

```ts
verifyAuditChain([first, second]); // { ok: true, problems: [] }
verifyAuditChain([second, first]);
// { ok: false, problems: [
//   'record 1: links to a previous record that is not in the log',
//   'record 2: does not link to record 1; a record was removed, added or reordered' ] }
```

### `reportHash()` and `AUDIT_STATEMENT`

```ts
function reportHash(report: EvaluationReport): string; // 'sha256:…' over canonical JSON
const AUDIT_STATEMENT: string;
```

`reportHash` is the hash records use for `reportHash`. `AUDIT_STATEMENT` is the
fixed text every record carries, saying what the record proves and what it does
not.
