/**
 * Audit records.
 *
 * An audit record is a small JSON document made when a report is produced.
 * It holds the report's hash, the engine and rule versions, pack digests,
 * the input fingerprints and the hash of the previous record, and is itself
 * hashed. Stored apart from the report (for example appended to a log file),
 * it lets anyone check later that:
 *
 * - the report has not been changed since the record was made;
 * - which engine, rules and packs produced it, and from which input data;
 * - no record was removed from or changed inside a chain of records.
 *
 * It does NOT prove that the input data is true, that events happened as
 * the data says, or that the organization complies with any law. Anyone who
 * can rewrite both the report and the whole log can forge a consistent
 * chain; keep the log where it cannot be rewritten (write-once storage, a
 * signed commit, a timestamping service) if that matters.
 */
import {
  canonicalHash,
  type EvaluationReport,
  type EngineInfo,
  type IsoDate,
  type OutcomeCounts,
  type OverallStatus,
} from '@worldcheck/core';

export const AUDIT_STATEMENT =
  'This record proves that the report with the hash below has not been changed since the record was made, and identifies the engine, rules, packs and input data used. It does not prove that the input data is true, that events happened as recorded, or that any law is complied with.';

export interface AuditRecord {
  auditVersion: '1.0';
  /** The report's `generatedAt`. */
  createdAt: string;
  /** `sha256:` canonical hash of the whole report. */
  reportHash: string;
  engine: EngineInfo;
  asOf: IsoDate;
  status: OverallStatus;
  outcomes: OutcomeCounts;
  /** Input datasets and their fingerprints. */
  inputs: { dataset: string; records: number; fingerprint?: string }[];
  /** Rule id → version, for every rule in the report. */
  rules: Record<string, string>;
  /** Pack id → version and, when known, digest. */
  rulesets: Record<string, { version: string; digest?: string }>;
  /** `sha256:` canonical hash of the report's context summary. */
  contextHash: string;
  /** `recordHash` of the previous record in the log, if any. */
  previousRecordHash?: string;
  statement: typeof AUDIT_STATEMENT;
  /** `sha256:` canonical hash of this record without `recordHash`. */
  recordHash: string;
}

export interface CreateAuditOptions {
  /** Pack digests by pack id, for example from `LoadedPack.digest`. */
  packDigests?: Readonly<Record<string, string>>;
  /** The previous record in the log, to chain to. */
  previous?: AuditRecord;
}

const hashRecord = (record: Omit<AuditRecord, 'recordHash'>): string => canonicalHash(record);

/** Hash of a report as audit records use it. */
export function reportHash(report: EvaluationReport): string {
  return canonicalHash(report);
}

/** Makes the audit record for a report. */
export function createAuditRecord(
  report: EvaluationReport,
  options: CreateAuditOptions = {},
): AuditRecord {
  const rules: Record<string, string> = {};
  for (const f of report.findings) rules[f.ruleId] = f.ruleVersion;
  const rulesets: AuditRecord['rulesets'] = {};
  for (const [id, version] of Object.entries(report.rulesets)) {
    const digest = options.packDigests?.[id];
    rulesets[id] = digest === undefined ? { version } : { version, digest };
  }
  const body: Omit<AuditRecord, 'recordHash'> = {
    auditVersion: '1.0',
    createdAt: report.generatedAt,
    reportHash: reportHash(report),
    engine: { name: report.engine.name, version: report.engine.version },
    asOf: report.asOf,
    status: report.status,
    outcomes: { ...report.summary.outcomes },
    inputs: ((report.inputs as EvaluationReport['inputs'] | undefined) ?? []).map((i) =>
      i.fingerprint === undefined
        ? { dataset: i.dataset, records: i.records }
        : { dataset: i.dataset, records: i.records, fingerprint: i.fingerprint },
    ),
    rules,
    rulesets,
    contextHash: canonicalHash(report.context),
    ...(options.previous === undefined ? {} : { previousRecordHash: options.previous.recordHash }),
    statement: AUDIT_STATEMENT,
  };
  return { ...body, recordHash: hashRecord(body) };
}

export interface AuditVerification {
  ok: boolean;
  problems: string[];
}

/**
 * Checks that a record is intact and, when a report is given, that it
 * belongs to that exact report.
 */
export function verifyAuditRecord(
  record: AuditRecord,
  report?: EvaluationReport,
): AuditVerification {
  const problems: string[] = [];
  const version: unknown = record.auditVersion;
  if (version !== '1.0') problems.push(`unsupported audit version ${JSON.stringify(version)}`);
  const { recordHash, ...body } = record;
  if (hashRecord(body) !== recordHash) problems.push('the record was changed after it was made');
  if (report !== undefined) {
    if (reportHash(report) !== record.reportHash) {
      problems.push(
        'the report does not match the record: it was changed, or it is a different report',
      );
    }
    const inputs = (report.inputs as EvaluationReport['inputs'] | undefined) ?? [];
    for (const i of inputs) {
      const r = record.inputs.find((x) => x.dataset === i.dataset);
      if (r === undefined || r.fingerprint !== i.fingerprint || r.records !== i.records) {
        problems.push(`input ${i.dataset} differs from the record`);
      }
    }
  }
  return { ok: problems.length === 0, problems };
}

/** Checks every record of a log and the links between them, in order. */
export function verifyAuditChain(records: readonly AuditRecord[]): AuditVerification {
  const problems: string[] = [];
  records.forEach((record, i) => {
    for (const p of verifyAuditRecord(record).problems) problems.push(`record ${i + 1}: ${p}`);
    const previous = records[i - 1];
    if (i === 0) {
      if (record.previousRecordHash !== undefined) {
        problems.push('record 1: links to a previous record that is not in the log');
      }
    } else if (record.previousRecordHash !== previous?.recordHash) {
      problems.push(
        `record ${i + 1}: does not link to record ${i}; a record was removed, added or reordered`,
      );
    }
  });
  return { ok: problems.length === 0, problems };
}
