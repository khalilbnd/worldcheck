/**
 * Public contracts of WorldCheck.
 *
 * These types are the stable API of the engine. JSON Schemas for the
 * data-only types (declarative rules, context, findings, reports) are
 * generated from this file into `schemas/`. Changing a type here is a
 * contract change: it needs a schema regeneration and a changeset.
 *
 * @packageDocumentation
 */

/* ------------------------------------------------------------------ */
/* JSON values                                                         */
/* ------------------------------------------------------------------ */

/** A JSON primitive. */
export type JsonPrimitive = string | number | boolean | null;

/** Any JSON value. */
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;

/** A JSON object. */
export interface JsonObject {
  [key: string]: JsonValue;
}

/* ------------------------------------------------------------------ */
/* Outcomes and classifications                                        */
/* ------------------------------------------------------------------ */

/**
 * Result of one rule.
 *
 * - `pass`: the rule ran and its technical condition holds.
 * - `fail`: the rule ran and its technical condition does not hold.
 * - `unknown`: the rule could not decide, usually because a required fact
 *   was not supplied. Never treated as a pass.
 * - `not_assessed`: the rule was not run (excluded, errored, timed out, or a
 *   prerequisite did not pass). The `reason` says why.
 * - `not_applicable`: the rule does not apply to this context
 *   (jurisdiction, industry, purpose or effective dates).
 */
export type Outcome = 'pass' | 'fail' | 'unknown' | 'not_assessed' | 'not_applicable';

/**
 * Overall status of a report.
 *
 * - `pass`: every assessed rule passed. A technical result only; it is not a
 *   statement of legal compliance.
 * - `fail`: at least one rule failed.
 * - `review_required`: nothing failed, but at least one rule could not be
 *   decided and needs human review.
 * - `not_assessed`: no rule was assessed.
 */
export type OverallStatus = 'pass' | 'fail' | 'review_required' | 'not_assessed';

/** How serious a failure of the rule is. */
export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

/** Review lifecycle of a rule. Draft rules are excluded unless opted in. */
export type LifecycleStatus = 'draft' | 'reviewed' | 'approved' | 'deprecated';

/**
 * Why a finding has the outcome it has, when the rule itself did not decide.
 *
 * - `missing_context`: a required fact or context field was not supplied.
 * - `out_of_scope`: jurisdiction, industry or purpose does not match.
 * - `not_yet_effective` / `no_longer_effective`: outside the rule's dates.
 * - `excluded_draft` / `excluded_deprecated`: lifecycle excluded by options.
 * - `dependency_missing`: a prerequisite rule is not registered.
 * - `dependency_not_passed`: a prerequisite rule did not pass.
 * - `dependency_not_applicable`: a prerequisite rule did not apply.
 * - `dependency_excluded`: a prerequisite rule was excluded by options.
 * - `rule_error`: the rule threw an error.
 * - `timeout`: the rule exceeded its time limit.
 * - `invalid_result`: the rule returned something that is not a valid result.
 * - `unsupported_check`: no handler is registered for a declarative check type.
 * - `invalid_check`: the declarative check's parameters are invalid.
 */
export type ReasonCode =
  | 'missing_context'
  | 'out_of_scope'
  | 'not_yet_effective'
  | 'no_longer_effective'
  | 'excluded_draft'
  | 'excluded_deprecated'
  | 'dependency_missing'
  | 'dependency_not_passed'
  | 'dependency_not_applicable'
  | 'dependency_excluded'
  | 'rule_error'
  | 'timeout'
  | 'invalid_result'
  | 'unsupported_check'
  | 'invalid_check';

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

/**
 * Rule identifier: lowercase, dot-separated segments, for example
 * `quality.required-field` or `gdpr.art30.records-of-processing`.
 *
 * @pattern ^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\.[a-z0-9]+(?:[-_][a-z0-9]+)*)*$
 * @maxLength 128
 */
export type RuleId = string;

/**
 * Semantic version, for example `1.0.0` or `1.1.0-beta.1`.
 *
 * @pattern ^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$
 */
export type SemVer = string;

/**
 * Calendar date in ISO 8601 form, `YYYY-MM-DD`.
 *
 * @pattern ^\d{4}-\d{2}-\d{2}$
 */
export type IsoDate = string;

/**
 * Fact key: dot-separated path into `EvaluationContext.facts`, for example
 * `organization.retention.periodDays`.
 *
 * @pattern ^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$
 * @maxLength 256
 */
export type FactKey = string;

/** A citation to the source a rule is based on. */
export interface Reference {
  /** Short name of the source, for example `GDPR` or `Law 18-07`. */
  source: string;
  /** Location inside the source, for example `Art. 5(1)(e)`. */
  citation?: string;
  /** Title of the cited provision or document. */
  title?: string;
  /** Link to the official text. */
  url?: string;
}

/**
 * When a rule applies. An absent list means "applies regardless".
 * If a list is present and the context does not supply the matching field,
 * the rule's outcome is `unknown`, never `pass`.
 */
export interface Applicability {
  /** Jurisdiction codes, for example `EU` or `DZ`. */
  jurisdictions?: string[];
  /** Industry codes. */
  industries?: string[];
  /** Processing purposes. */
  purposes?: string[];
}

/** What a rule needs from the evaluation context before it can run. */
export interface RuleRequirements {
  /** Facts that must be present (not `null` or absent) in the context. */
  facts?: FactKey[];
}

/** Metadata shared by every rule, declarative or code. */
export interface RuleMetadata {
  id: RuleId;
  version: SemVer;
  /**
   * Domain the rule belongs to, for example `quality`, `privacy` or `integrity`.
   *
   * @pattern ^[a-z][a-z0-9-]*$
   */
  domain: string;
  /** One-line human-readable title. */
  title: string;
  /** Longer explanation of what the rule checks. */
  description?: string;
  severity: Severity;
  status: LifecycleStatus;
  applicability?: Applicability;
  /** First day the rule applies (inclusive). */
  effectiveFrom?: IsoDate;
  /** Last day the rule applies (inclusive). */
  effectiveUntil?: IsoDate;
  /** Sources the rule is based on. Required for regulatory rule packs. */
  references?: Reference[];
  /** How to fix a failure. */
  remediation?: string;
  requires?: RuleRequirements;
  /** Rules that must pass before this rule runs. */
  dependsOn?: RuleId[];
  /**
   * Time limit for this rule in milliseconds.
   *
   * @minimum 1
   * @maximum 600000
   */
  timeoutMs?: number;
  tags?: string[];
  /** For deprecated rules: the rules that replace this one. */
  replacedBy?: RuleId[];
}

/**
 * A declarative check: a check type plus its parameters. Check types are
 * implemented by check handlers registered with the engine.
 */
export interface DeclarativeCheck {
  /**
   * Check type, for example `required` or `json-schema`.
   *
   * @pattern ^[a-z][a-z0-9-]*$
   */
  type: string;
  [parameter: string]: JsonValue;
}

/** A rule expressed as data. Safe to load from untrusted sources. */
export interface DeclarativeRule extends RuleMetadata {
  check: DeclarativeCheck;
}

/** A rule implemented in TypeScript. Only load from packages you trust. */
export interface CodeRule extends RuleMetadata {
  evaluate: RuleEvaluateFunction;
}

/** A rule: declarative (`check`) or code (`evaluate`), never both. */
export type Rule = DeclarativeRule | CodeRule;

/* ------------------------------------------------------------------ */
/* Evaluation input and context                                        */
/* ------------------------------------------------------------------ */

/** One record of a dataset. */
export type DataRecord = Readonly<JsonObject>;

/** A named collection of records, for example the rows of a CSV file. */
export interface Dataset {
  /** Name used to refer to the dataset in rules and findings. */
  name: string;
  records: readonly DataRecord[];
  /** Where the records came from and what the input layer noticed while reading them. */
  source?: DatasetSource;
}

/** Origin of a dataset, as recorded by an input adapter. */
export interface DatasetSource {
  /** Input format, for example `json` or `csv`. */
  format: string;
  /** Field names in source order, when the format has a header (CSV). */
  fields?: readonly string[];
  /** Problems found while reading that did not stop the read. */
  issues?: readonly InputIssue[];
}

/** A problem the input layer found while reading data. */
export interface InputIssue {
  /** Machine-readable code, for example `ragged_row`. */
  code: string;
  message: string;
  /** 1-based line in the source text, when known. */
  line?: number;
  /** 0-based record index, when the issue belongs to a record. */
  record?: number;
}

/** The data a run evaluates. */
export interface EvaluationInput {
  datasets?: readonly Dataset[];
}

/** Pinned versions that make a run reproducible. */
export interface VersionPins {
  /** Exact engine version required. The run is refused if it differs. */
  engine?: SemVer;
  /** Exact rule versions to use, by rule id. */
  rules?: Record<RuleId, SemVer>;
  /** Rule pack versions in use, by pack id. Recorded in the report. */
  rulesets?: Record<string, SemVer>;
}

/** Who and what is being evaluated. */
export interface EvaluationContext {
  /** Jurisdiction codes in scope, for example `["EU"]` or `["DZ"]`. */
  jurisdictions?: string[];
  industry?: string;
  purpose?: string;
  /** Facts supplied about the organization, addressed by `FactKey`. */
  facts?: JsonObject;
  /** Reference date for effective-date checks. Defaults to the clock's date (UTC). */
  asOf?: IsoDate;
  pins?: VersionPins;
}

/* ------------------------------------------------------------------ */
/* Rule execution (code rules and check handlers)                      */
/* ------------------------------------------------------------------ */

/** The subset of `AbortSignal` the engine relies on. */
export interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}

/** What a rule sees while it runs. */
export interface RuleExecutionContext {
  readonly rule: Readonly<RuleMetadata>;
  readonly context: Readonly<EvaluationContext>;
  readonly datasets: readonly Dataset[];
  /** Reference date of the run. */
  readonly asOf: IsoDate;
  /** Aborted when the rule times out. Long-running async rules should check it. */
  readonly signal: AbortSignalLike;
  /**
   * Throws once the rule has used up its time limit, which makes its outcome
   * `not_assessed` with reason `timeout`. The engine cannot interrupt
   * synchronous code, so a rule that loops over many records should call this
   * every few thousand iterations. It is cheap.
   */
  checkTime(): void;
  /** Looks up a dataset by name. */
  dataset(name: string): Dataset | undefined;
  /** Returns a fact, or `undefined` if it is absent or `null`. */
  fact(key: FactKey): JsonValue | undefined;
  /**
   * Returns a fact or stops the rule with outcome `unknown`, naming the
   * missing fact.
   */
  requireFact(key: FactKey): JsonValue;
  /** Outcome of a declared dependency. */
  dependency(id: RuleId): Outcome | undefined;
}

/** Evidence a rule reports. Never put raw sensitive values here. */
/** A place in the input that evidence points to. */
export interface EvidenceLocation {
  dataset?: string;
  record?: number;
  path?: string;
}

export interface EvidenceInput {
  /** Dataset name. */
  dataset?: string;
  /** Zero-based record index within the dataset. */
  record?: number;
  /** Field path, for example `customer.email` or `items[2].price`. */
  path?: string;
  /** Masked representation of the value, never the raw value. */
  maskedValue?: string;
  /** Short explanation. */
  note?: string;
  /**
   * What the evidence is about, as a dotted category such as `pii.email`,
   * `integrity.orphan` or `classification.special`.
   */
  category?: string;
  /**
   * Confidence of a heuristic detection, from 0 to 1, rounded to two
   * decimals. Absent for exact checks.
   */
  confidence?: number;
  /** Other places involved, such as the record a duplicate repeats. At most 10. */
  related?: EvidenceLocation[];
}

/** What a rule returns. */
export interface RuleResult {
  outcome: Outcome;
  message?: string;
  evidence?: EvidenceInput[];
  /** Facts that were needed but missing (with outcome `unknown`). */
  missingFacts?: FactKey[];
}

/** Implementation of a code rule. */
export type RuleEvaluateFunction = (ctx: RuleExecutionContext) => RuleResult | Promise<RuleResult>;

/** Implementation of a declarative check type. */
export type CheckHandler = (
  check: Readonly<DeclarativeCheck>,
  ctx: RuleExecutionContext,
) => RuleResult | Promise<RuleResult>;

/* ------------------------------------------------------------------ */
/* Findings and reports                                                */
/* ------------------------------------------------------------------ */

/** Evidence as recorded in a report. */
export interface Evidence extends EvidenceInput {
  /** Stable identifier, unique within the report. */
  id: string;
}

/** Why the engine, rather than the rule, decided the outcome. */
export interface FindingReason {
  code: ReasonCode;
  detail?: string;
}

/** The result of one rule in one run. */
export interface Finding {
  ruleId: RuleId;
  ruleVersion: SemVer;
  domain: string;
  title: string;
  severity: Severity;
  /** Lifecycle status of the rule that produced this finding. */
  lifecycle: LifecycleStatus;
  outcome: Outcome;
  message: string;
  reason?: FindingReason;
  missingFacts?: FactKey[];
  evidence: Evidence[];
  /** Number of evidence items dropped because of the per-finding limit. */
  evidenceOmitted?: number;
  references: Reference[];
  remediation?: string;
}

/** Counts by outcome. */
export interface OutcomeCounts {
  pass: number;
  fail: number;
  unknown: number;
  not_assessed: number;
  not_applicable: number;
}

/** Counts of failed findings by severity. */
export interface SeverityCounts {
  info: number;
  low: number;
  medium: number;
  high: number;
  critical: number;
}

/** Totals for a report. */
export interface ReportSummary {
  total: number;
  outcomes: OutcomeCounts;
  failuresBySeverity: SeverityCounts;
}

/** The parts of the context recorded in a report. Fact values are never copied. */
/** A dataset as seen by the engine. */
export interface InputSummary {
  dataset: string;
  /** Source format, for example `csv` or `json`, when the adapter recorded it. */
  format?: string;
  records: number;
  /**
   * `sha256:` hash of the records in canonical JSON, in order. Proves which
   * data a report was produced from; it says nothing about whether the data is true.
   */
  fingerprint?: string;
}

export interface ContextSummary {
  jurisdictions?: string[];
  industry?: string;
  purpose?: string;
  /** Keys of the facts that were supplied, sorted. Values are not recorded. */
  factsProvided: FactKey[];
}

/** Identity of the engine that produced a report. */
export interface EngineInfo {
  name: string;
  version: SemVer;
}

/** The output of a run. */
export interface EvaluationReport {
  /** Version of this report format. */
  schemaVersion: '1.0';
  engine: EngineInfo;
  /** When the report was produced (from the injected clock). */
  generatedAt: string;
  asOf: IsoDate;
  context: ContextSummary;
  /** Rule pack versions in use, as pinned in the context. */
  rulesets: Record<string, SemVer>;
  status: OverallStatus;
  /** Plain-language meaning of `status`. */
  statusExplanation: string;
  summary: ReportSummary;
  /** The datasets evaluated, sorted by name. */
  inputs: InputSummary[];
  /** One finding per rule, sorted by domain, rule id and version. */
  findings: Finding[];
  /** Results are technical and policy evaluations, not legal advice or certification. */
  disclaimer: string;
}
