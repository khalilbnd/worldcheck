# @worldcheck/report

Self-contained HTML reports and audit records for WorldCheck reports.

```ts
import { formatReportHtml, createAuditRecord, verifyAuditRecord } from '@worldcheck/report';

const html = formatReportHtml(report, { title: 'Customer data' }); // one file, no scripts
const record = createAuditRecord(report, { previous: lastRecord });
verifyAuditRecord(record, report); // { ok: true, problems: [] }
```

An audit record proves that a report has not been changed since the record was made, and identifies the engine, rules, packs and input data used. It does not prove that the input data is true or that any law is complied with. See [audit records](../../docs/guide/audit.md).
