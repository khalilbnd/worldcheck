import type {
  Finding,
  OutcomeCounts,
  OverallStatus,
  ReasonCode,
  ReportSummary,
  SeverityCounts,
} from './types.js';

/** Included in every report. Not configurable. */
export const DISCLAIMER =
  'WorldCheck results are technical and policy evaluations of the data and facts supplied. ' +
  'They are not legal advice, not a legal compliance determination and not a certification. ' +
  'A "pass" means only that the assessed technical checks passed.';

/** Not-assessed reasons that mean "could not be decided" and need a human. */
const REVIEW_REASONS: ReadonlySet<ReasonCode> = new Set<ReasonCode>([
  'rule_error',
  'timeout',
  'invalid_result',
  'unsupported_check',
  'invalid_check',
  'dependency_missing',
  'dependency_not_passed',
]);

const STATUS_EXPLANATIONS: Record<OverallStatus, string> = {
  pass:
    'Every assessed check passed. This is a technical result about the supplied data and facts, ' +
    'not a statement of legal compliance.',
  fail: 'At least one check failed. See the failed findings and their remediation.',
  review_required:
    'No check failed, but at least one could not be decided (unknown, error, timeout or an unmet ' +
    'prerequisite). A person needs to review those findings.',
  not_assessed: 'No applicable check was assessed, so nothing can be concluded.',
};

export function explainStatus(status: OverallStatus): string {
  return STATUS_EXPLANATIONS[status];
}

/** Totals by outcome and failed findings by severity. */
export function summarize(findings: readonly Finding[]): ReportSummary {
  const outcomes: OutcomeCounts = {
    pass: 0,
    fail: 0,
    unknown: 0,
    not_assessed: 0,
    not_applicable: 0,
  };
  const failuresBySeverity: SeverityCounts = { info: 0, low: 0, medium: 0, high: 0, critical: 0 };
  for (const f of findings) {
    outcomes[f.outcome]++;
    if (f.outcome === 'fail') failuresBySeverity[f.severity]++;
  }
  return { total: findings.length, outcomes, failuresBySeverity };
}

/**
 * Overall status: `fail` if anything failed; otherwise `review_required` if
 * anything is unknown or could not be assessed for a reason a person must
 * look at; otherwise `pass` if anything passed; otherwise `not_assessed`.
 * Rules excluded on purpose (drafts, out of scope) do not trigger review.
 */
export function overallStatus(findings: readonly Finding[]): OverallStatus {
  let pass = false;
  let review = false;
  for (const f of findings) {
    if (f.outcome === 'fail') return 'fail';
    if (f.outcome === 'pass') pass = true;
    if (f.outcome === 'unknown') review = true;
    if (
      f.outcome === 'not_assessed' &&
      f.reason !== undefined &&
      REVIEW_REASONS.has(f.reason.code)
    ) {
      review = true;
    }
  }
  if (review) return 'review_required';
  return pass ? 'pass' : 'not_assessed';
}

/** Code-point string comparison, independent of the host locale. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sorts findings by domain, then rule id, then version. Returns a new array. */
export function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      compareStrings(a.domain, b.domain) ||
      compareStrings(a.ruleId, b.ruleId) ||
      compareStrings(a.ruleVersion, b.ruleVersion),
  );
}
