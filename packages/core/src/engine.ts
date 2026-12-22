import { BUILTIN_CHECKS } from './builtin-checks.js';
import {
  InvalidCheckError,
  MissingFactError,
  RuleTimeoutError,
  VersionPinError,
  WorldCheckError,
} from './errors.js';
import { listFactKeys, lookupFact } from './facts.js';
import { datasetFingerprint } from './hash.js';
import { clearHostTimeout, createAbortController, hostNow, setHostTimeout } from './host.js';
import { RuleRegistry, assessApplicability, type RuleSelector } from './registry.js';
import {
  DISCLAIMER,
  compareStrings,
  explainStatus,
  overallStatus,
  sortFindings,
  summarize,
} from './report.js';
import type {
  CheckHandler,
  ContextSummary,
  Dataset,
  EvaluationContext,
  EvaluationInput,
  EvaluationReport,
  EvidenceInput,
  EvidenceLocation,
  Finding,
  InputSummary,
  FindingReason,
  Outcome,
  ReasonCode,
  Reference,
  Rule,
  RuleExecutionContext,
  RuleId,
  RuleResult,
} from './types.js';
import { MAX_RULE_TIMEOUT_MS, validateContext } from './validate.js';
import { ENGINE_NAME, ENGINE_VERSION } from './version.js';

/** Engine configuration. */
export interface EngineOptions {
  /** Rule registry to evaluate. A new empty registry by default. */
  registry?: RuleRegistry;
  /** Injected clock. Fix it to get byte-identical reports. */
  clock?: () => Date;
  /** Time limit for rules that do not set `timeoutMs`. Default 10 000 ms. */
  defaultTimeoutMs?: number;
  /** Maximum number of rules running at once. Default 8. */
  concurrency?: number;
  /** Evidence items kept per finding; the rest are counted. Default 100. */
  maxEvidencePerFinding?: number;
  /**
   * Include error messages thrown by rules in reports. Off by default,
   * because a message may quote the raw value that caused it.
   */
  exposeErrorMessages?: boolean;
  /** Handlers for declarative check types, by type name. */
  checkHandlers?: Readonly<Record<string, CheckHandler>>;
  /** Register the built-in check types (`required`, `type`, `format`, …). Default true. */
  builtinChecks?: boolean;
  /**
   * Put a SHA-256 fingerprint of each dataset in the report's `inputs`.
   * Default true. Hashing reads every record once.
   */
  fingerprintInputs?: boolean;
}

/** Options for one run. */
export interface EvaluateOptions extends Omit<RuleSelector, 'pins'> {
  /** Run rules with lifecycle status `draft`. Off by default. */
  includeDraft?: boolean;
  /** Run rules with lifecycle status `deprecated`. Off by default. */
  includeDeprecated?: boolean;
}

const OUTCOMES: readonly Outcome[] = ['pass', 'fail', 'unknown', 'not_assessed', 'not_applicable'];
const CHECK_TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;
const MAX_MASKED_LENGTH = 256;
const MAX_TEXT_LENGTH = 2_000;
const MAX_RELATED = 10;

const DEFAULT_MESSAGES: Record<Outcome, string> = {
  pass: 'Check passed.',
  fail: 'Check failed.',
  unknown: 'The check could not be decided.',
  not_assessed: 'The check was not assessed.',
  not_applicable: 'The check does not apply to this context.',
};

class Semaphore {
  #available: number;
  readonly #waiting: (() => void)[] = [];

  constructor(size: number) {
    this.#available = size;
  }

  async acquire(): Promise<void> {
    if (this.#available > 0) {
      this.#available--;
      return;
    }
    await new Promise<void>((resolve) => this.#waiting.push(resolve));
  }

  release(): void {
    const next = this.#waiting.shift();
    if (next !== undefined) next();
    else this.#available++;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function positiveInteger(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new WorldCheckError('invalid_option', `${name} must be a positive integer`);
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/**
 * Evaluates registered rules against data and context and produces an
 * `EvaluationReport`. One engine can run many evaluations.
 */
export class Engine {
  readonly registry: RuleRegistry;
  readonly #clock: () => Date;
  readonly #defaultTimeoutMs: number;
  readonly #concurrency: number;
  readonly #maxEvidence: number;
  readonly #exposeErrors: boolean;
  readonly #fingerprint: boolean;
  readonly #handlers = new Map<string, CheckHandler>();

  constructor(options: EngineOptions = {}) {
    this.registry = options.registry ?? new RuleRegistry();
    this.#clock = options.clock ?? (() => new Date());
    this.#defaultTimeoutMs = positiveInteger(options.defaultTimeoutMs, 10_000, 'defaultTimeoutMs');
    if (this.#defaultTimeoutMs > MAX_RULE_TIMEOUT_MS) {
      throw new WorldCheckError(
        'invalid_option',
        `defaultTimeoutMs must be at most ${MAX_RULE_TIMEOUT_MS}`,
      );
    }
    this.#concurrency = positiveInteger(options.concurrency, 8, 'concurrency');
    this.#maxEvidence = positiveInteger(
      options.maxEvidencePerFinding,
      100,
      'maxEvidencePerFinding',
    );
    this.#exposeErrors = options.exposeErrorMessages ?? false;
    this.#fingerprint = options.fingerprintInputs ?? true;
    if (options.builtinChecks !== false) {
      for (const [type, handler] of Object.entries(BUILTIN_CHECKS)) {
        this.registerCheckType(type, handler);
      }
    }
    for (const [type, handler] of Object.entries(options.checkHandlers ?? {})) {
      this.registerCheckType(type, handler);
    }
  }

  /** Registers the handler for a declarative check type. */
  registerCheckType(type: string, handler: CheckHandler): void {
    if (!CHECK_TYPE_PATTERN.test(type)) {
      throw new WorldCheckError('invalid_check_type', `Invalid check type "${type}"`);
    }
    if (typeof handler !== 'function') {
      throw new WorldCheckError('invalid_check_type', `Handler for "${type}" must be a function`);
    }
    if (this.#handlers.has(type)) {
      throw new WorldCheckError(
        'duplicate_check_type',
        `Check type "${type}" is already registered`,
      );
    }
    this.#handlers.set(type, handler);
  }

  /** Registered declarative check types, sorted. */
  checkTypes(): string[] {
    return [...this.#handlers.keys()].sort();
  }

  /**
   * Runs the selected rules and returns a report. Individual rule failures
   * never reject this promise; invalid input, context or pins do.
   */
  async evaluate(
    input: EvaluationInput = {},
    context: EvaluationContext = {},
    options: EvaluateOptions = {},
  ): Promise<EvaluationReport> {
    const ctx = deepFreeze(validateContext(context));
    if (ctx.pins?.engine !== undefined && ctx.pins.engine !== ENGINE_VERSION) {
      throw new VersionPinError(
        `Context pins engine ${ctx.pins.engine}, but this is ${ENGINE_NAME} ${ENGINE_VERSION}`,
      );
    }
    const datasets = this.#indexDatasets(input);
    const now = this.#clock();
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
      throw new WorldCheckError('invalid_clock', 'The clock returned an invalid date');
    }
    const generatedAt = now.toISOString();
    const asOf = ctx.asOf ?? generatedAt.slice(0, 10);

    const selector: RuleSelector = {};
    if (options.domains !== undefined) selector.domains = options.domains;
    if (options.ruleIds !== undefined) selector.ruleIds = options.ruleIds;
    if (options.tags !== undefined) selector.tags = options.tags;
    if (ctx.pins?.rules !== undefined) selector.pins = ctx.pins.rules;
    const rules = this.#withDependencies(this.registry.select(selector), ctx);

    const run = new Run(this.#runSettings(), ctx, datasets, asOf, options);
    const results = new Map<RuleId, Promise<Finding>>();
    for (const rule of topologicalOrder(rules)) {
      results.set(rule.id, run.evaluateRule(rule, results));
    }
    const findings = sortFindings(await Promise.all(results.values()));

    const status = overallStatus(findings);
    const rulesets: Record<string, string> = {};
    for (const key of Object.keys(ctx.pins?.rulesets ?? {}).sort(compareStrings)) {
      rulesets[key] = ctx.pins?.rulesets?.[key] as string;
    }
    return {
      schemaVersion: '1.0',
      engine: { name: ENGINE_NAME, version: ENGINE_VERSION },
      generatedAt,
      asOf,
      context: summarizeContext(ctx),
      rulesets,
      status,
      statusExplanation: explainStatus(status),
      summary: summarize(findings),
      inputs: this.#summarizeInputs(datasets),
      findings,
      disclaimer: DISCLAIMER,
    };
  }

  #runSettings(): RunSettings {
    return {
      defaultTimeoutMs: this.#defaultTimeoutMs,
      maxEvidence: this.#maxEvidence,
      exposeErrors: this.#exposeErrors,
      handlers: new Map(this.#handlers),
      concurrency: this.#concurrency,
    };
  }

  #summarizeInputs(datasets: ReadonlyMap<string, Dataset>): InputSummary[] {
    return [...datasets.keys()].sort(compareStrings).map((name) => {
      const dataset = datasets.get(name) as Dataset;
      const format = dataset.source?.format;
      const summary: InputSummary =
        typeof format === 'string'
          ? { dataset: name, format: truncate(format, 64), records: dataset.records.length }
          : { dataset: name, records: dataset.records.length };
      if (this.#fingerprint) summary.fingerprint = datasetFingerprint(dataset);
      return summary;
    });
  }

  #indexDatasets(input: EvaluationInput): Map<string, Dataset> {
    const map = new Map<string, Dataset>();
    if (!isRecord(input)) throw new WorldCheckError('invalid_input', 'Input must be an object');
    const list: unknown = input['datasets'] ?? [];
    if (!Array.isArray(list)) {
      throw new WorldCheckError('invalid_input', 'input.datasets must be an array');
    }
    for (const ds of list as unknown[]) {
      if (!isRecord(ds) || typeof ds['name'] !== 'string' || !Array.isArray(ds['records'])) {
        throw new WorldCheckError(
          'invalid_input',
          'Each dataset needs a string "name" and a "records" array',
        );
      }
      if (map.has(ds['name'])) {
        throw new WorldCheckError('invalid_input', `Duplicate dataset name "${ds['name']}"`);
      }
      map.set(ds['name'], ds as unknown as Dataset);
    }
    return map;
  }

  /** Adds registered prerequisites of selected rules, transitively. */
  #withDependencies(selected: Rule[], ctx: EvaluationContext): Rule[] {
    const byId = new Map(selected.map((r) => [r.id, r]));
    const queue = [...selected];
    while (queue.length > 0) {
      const rule = queue.shift() as Rule;
      for (const dep of rule.dependsOn ?? []) {
        if (byId.has(dep)) continue;
        const pins = ctx.pins?.rules;
        const pinned =
          pins !== undefined && Object.prototype.hasOwnProperty.call(pins, dep)
            ? pins[dep]
            : undefined;
        const depRule = this.registry.get(dep, pinned);
        if (depRule === undefined) continue; // reported as dependency_missing
        byId.set(dep, depRule);
        queue.push(depRule);
      }
    }
    return [...byId.values()];
  }
}

/** Orders rules so that dependencies come first; ties broken by id. */
function topologicalOrder(rules: readonly Rule[]): Rule[] {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const indegree = new Map<RuleId, number>();
  const dependents = new Map<RuleId, RuleId[]>();
  for (const r of rules) {
    const deps = (r.dependsOn ?? []).filter((d) => byId.has(d));
    indegree.set(r.id, deps.length);
    for (const d of deps) dependents.set(d, [...(dependents.get(d) ?? []), r.id]);
  }
  const ready = [...indegree].filter(([, n]) => n === 0).map(([id]) => id);
  const order: Rule[] = [];
  while (ready.length > 0) {
    ready.sort(compareStrings);
    const id = ready.shift() as RuleId;
    order.push(byId.get(id) as Rule);
    for (const next of dependents.get(id) ?? []) {
      const n = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, n);
      if (n === 0) ready.push(next);
    }
  }
  if (order.length !== rules.length) {
    // The registry rejects cycles, so this indicates a bug.
    throw new WorldCheckError('dependency_cycle', 'Selected rules contain a dependency cycle');
  }
  return order;
}

function summarizeContext(ctx: EvaluationContext): ContextSummary {
  const summary: ContextSummary = { factsProvided: listFactKeys(ctx.facts) };
  if (ctx.jurisdictions !== undefined) summary.jurisdictions = [...ctx.jurisdictions];
  if (ctx.industry !== undefined) summary.industry = ctx.industry;
  if (ctx.purpose !== undefined) summary.purpose = ctx.purpose;
  return summary;
}

function copyReferences(refs: readonly Reference[] | undefined): Reference[] {
  return (refs ?? []).map((r) => {
    const out: Reference = { source: r.source };
    if (r.citation !== undefined) out.citation = r.citation;
    if (r.title !== undefined) out.title = r.title;
    if (r.url !== undefined) out.url = r.url;
    return out;
  });
}

interface RunSettings {
  defaultTimeoutMs: number;
  maxEvidence: number;
  exposeErrors: boolean;
  handlers: ReadonlyMap<string, CheckHandler>;
  concurrency: number;
}

/** State of one `evaluate` call. */
class Run {
  readonly #ctx: EvaluationContext;
  readonly #datasets: Map<string, Dataset>;
  readonly #datasetList: readonly Dataset[];
  readonly #asOf: string;
  readonly #options: EvaluateOptions;
  readonly #semaphore: Semaphore;
  readonly #settings: RunSettings;

  constructor(
    settings: RunSettings,
    ctx: EvaluationContext,
    datasets: Map<string, Dataset>,
    asOf: string,
    options: EvaluateOptions,
  ) {
    this.#ctx = ctx;
    this.#datasets = datasets;
    this.#datasetList = Object.freeze([...datasets.values()]);
    this.#asOf = asOf;
    this.#options = options;
    this.#settings = settings;
    this.#semaphore = new Semaphore(settings.concurrency);
  }

  async evaluateRule(rule: Rule, results: ReadonlyMap<RuleId, Promise<Finding>>): Promise<Finding> {
    const base = (outcome: Outcome, message: string, reason?: FindingReason): Finding => {
      const f: Finding = {
        ruleId: rule.id,
        ruleVersion: rule.version,
        domain: rule.domain,
        title: rule.title,
        severity: rule.severity,
        lifecycle: rule.status,
        outcome,
        message,
        evidence: [],
        references: copyReferences(rule.references),
      };
      if (reason !== undefined) f.reason = reason;
      if (rule.remediation !== undefined) f.remediation = rule.remediation;
      return f;
    };
    const decided = (outcome: Outcome, code: ReasonCode, detail: string): Finding =>
      base(outcome, detail, { code, detail });

    // 1. Lifecycle.
    if (rule.status === 'draft' && this.#options.includeDraft !== true) {
      return decided(
        'not_assessed',
        'excluded_draft',
        'Draft rule excluded; opt in to run draft rules.',
      );
    }
    if (rule.status === 'deprecated' && this.#options.includeDeprecated !== true) {
      const replaced =
        rule.replacedBy !== undefined && rule.replacedBy.length > 0
          ? ` Replaced by ${rule.replacedBy.join(', ')}.`
          : '';
      return decided('not_assessed', 'excluded_deprecated', `Deprecated rule excluded.${replaced}`);
    }

    // 2. Effective dates and applicability.
    const applicability = assessApplicability(rule, this.#ctx, this.#asOf);
    if (applicability.status === 'not_applicable') {
      return decided('not_applicable', applicability.code, applicability.detail);
    }
    if (applicability.status === 'unknown') {
      const f = decided('unknown', 'missing_context', applicability.detail);
      f.missingFacts = applicability.missing;
      return f;
    }

    // 3. Prerequisites.
    const depIds = rule.dependsOn ?? [];
    const missingDeps = depIds.filter((d) => !results.has(d));
    if (missingDeps.length > 0) {
      return decided(
        'not_assessed',
        'dependency_missing',
        `Prerequisite rules are not registered: ${missingDeps.join(', ')}`,
      );
    }
    const depFindings = await Promise.all(depIds.map((d) => results.get(d) as Promise<Finding>));
    const depOutcomes = new Map(depFindings.map((f) => [f.ruleId, f.outcome]));
    const notPassed = depFindings.filter((f) => f.outcome !== 'pass');
    if (notPassed.length > 0) {
      const list = notPassed.map((f) => `${f.ruleId} (${f.outcome})`).join(', ');
      const excluded = notPassed.filter(
        (f) =>
          f.reason?.code === 'excluded_draft' ||
          f.reason?.code === 'excluded_deprecated' ||
          f.reason?.code === 'dependency_excluded',
      );
      if (excluded.length > 0) {
        return decided(
          'not_assessed',
          'dependency_excluded',
          `Prerequisites were excluded: ${list}`,
        );
      }
      if (notPassed.every((f) => f.outcome === 'not_applicable')) {
        return decided(
          'not_applicable',
          'dependency_not_applicable',
          `Prerequisites do not apply: ${list}`,
        );
      }
      return decided(
        'not_assessed',
        'dependency_not_passed',
        `Prerequisites did not pass: ${list}`,
      );
    }

    // 4. Required facts.
    const missingFacts = (rule.requires?.facts ?? []).filter(
      (key) => lookupFact(this.#ctx.facts, key) === undefined,
    );
    if (missingFacts.length > 0) {
      const f = decided(
        'unknown',
        'missing_context',
        `Required facts were not supplied: ${missingFacts.join(', ')}`,
      );
      f.missingFacts = missingFacts;
      return f;
    }

    // 5. Run.
    let implementation: () => RuleResult | Promise<RuleResult>;
    const controller = createAbortController();
    const timeoutMs = rule.timeoutMs ?? this.#settings.defaultTimeoutMs;
    // Set when the rule's code starts to run (see below).
    let startedAt = Number.POSITIVE_INFINITY;
    const execCtx: RuleExecutionContext = {
      rule,
      context: this.#ctx,
      datasets: this.#datasetList,
      asOf: this.#asOf,
      signal: controller.signal,
      checkTime: () => {
        if (hostNow() - startedAt > timeoutMs) {
          controller.abort();
          throw new RuleTimeoutError(rule.id, timeoutMs);
        }
      },
      dataset: (name) => this.#datasets.get(name),
      fact: (key) => lookupFact(this.#ctx.facts, key),
      requireFact: (key) => {
        const value = lookupFact(this.#ctx.facts, key);
        if (value === undefined) throw new MissingFactError(key);
        return value;
      },
      dependency: (id) => depOutcomes.get(id),
    };
    if ('evaluate' in rule) {
      const fn = rule.evaluate;
      implementation = () => fn(execCtx);
    } else {
      const handler = this.#settings.handlers.get(rule.check.type);
      if (handler === undefined) {
        return decided(
          'not_assessed',
          'unsupported_check',
          `No handler is registered for check type "${rule.check.type}"`,
        );
      }
      const check = rule.check;
      implementation = () => handler(check, execCtx);
    }

    await this.#semaphore.acquire();
    let handle: unknown;
    let raw: unknown;
    try {
      const timeout = new Promise<never>((_, reject) => {
        handle = setHostTimeout(() => {
          controller.abort();
          reject(new RuleTimeoutError(rule.id, timeoutMs));
        }, timeoutMs);
      });
      // The clock for checkTime starts when the rule's code starts. Rules that
      // got a slot at the same time run one after another when they are
      // synchronous, and one rule's time must not count against the next.
      const started = Promise.resolve().then(() => {
        startedAt = hostNow();
        return implementation();
      });
      raw = await Promise.race([started, timeout]);
    } catch (error) {
      if (error instanceof MissingFactError) {
        const f = decided(
          'unknown',
          'missing_context',
          `Required fact was not supplied: ${error.fact}`,
        );
        f.missingFacts = [error.fact];
        return f;
      }
      if (error instanceof InvalidCheckError) {
        return decided('not_assessed', 'invalid_check', error.message);
      }
      if (error instanceof RuleTimeoutError) {
        return decided(
          'not_assessed',
          'timeout',
          `Rule exceeded its time limit of ${timeoutMs} ms`,
        );
      }
      return decided('not_assessed', 'rule_error', this.#describeError(error));
    } finally {
      clearHostTimeout(handle);
      this.#semaphore.release();
    }

    // 6. Validate and normalize the result.
    const result = this.#normalizeResult(raw);
    if (typeof result === 'string') return decided('not_assessed', 'invalid_result', result);
    const finding = base(result.outcome, result.message ?? DEFAULT_MESSAGES[result.outcome]);
    if (
      result.outcome === 'unknown' &&
      result.missingFacts !== undefined &&
      result.missingFacts.length > 0
    ) {
      finding.missingFacts = [...new Set(result.missingFacts)].sort(compareStrings);
    }
    const evidence = sortEvidence(result.evidence ?? []);
    const kept = evidence.slice(0, this.#settings.maxEvidence);
    finding.evidence = kept.map((e, i) => ({ id: `${rule.id}#${i + 1}`, ...e }));
    if (evidence.length > kept.length) finding.evidenceOmitted = evidence.length - kept.length;
    return finding;
  }

  #describeError(error: unknown): string {
    const name = error instanceof Error ? error.name : 'Non-error value';
    if (this.#settings.exposeErrors && error instanceof Error) {
      return truncate(`Rule threw ${name}: ${error.message}`, MAX_TEXT_LENGTH);
    }
    return `Rule threw ${name}. Error messages are hidden by default because they may contain raw values; set exposeErrorMessages to see them.`;
  }

  /** Returns a clean result, or a string describing why the result is invalid. */
  #normalizeResult(raw: unknown): RuleResult | string {
    if (!isRecord(raw)) return 'Rule returned something that is not a result object.';
    const outcome = raw['outcome'];
    if (typeof outcome !== 'string' || !OUTCOMES.includes(outcome as Outcome)) {
      return `Rule returned an invalid outcome; expected one of ${OUTCOMES.join(', ')}.`;
    }
    const result: RuleResult = { outcome: outcome as Outcome };
    const message = raw['message'];
    if (message !== undefined) {
      if (typeof message !== 'string') return 'Rule returned a message that is not a string.';
      result.message = truncate(message, MAX_TEXT_LENGTH);
    }
    const missing = raw['missingFacts'];
    if (missing !== undefined) {
      if (!Array.isArray(missing) || !missing.every((m) => typeof m === 'string')) {
        return 'Rule returned missingFacts that is not an array of strings.';
      }
      result.missingFacts = missing;
    }
    const evidence = raw['evidence'];
    if (evidence !== undefined) {
      if (!Array.isArray(evidence)) return 'Rule returned evidence that is not an array.';
      const out: EvidenceInput[] = [];
      for (const item of evidence as unknown[]) {
        const e = normalizeEvidence(item);
        if (e === undefined) return 'Rule returned a malformed evidence item.';
        out.push(e);
      }
      result.evidence = out;
    }
    return result;
  }
}

/** Copies only the known evidence fields, in a fixed order. */
function normalizeEvidence(item: unknown): EvidenceInput | undefined {
  if (!isRecord(item)) return undefined;
  const out: EvidenceInput = {};
  const { dataset, record, path, maskedValue, note, category, confidence, related } = item;
  if (dataset !== undefined) {
    if (typeof dataset !== 'string') return undefined;
    out.dataset = truncate(dataset, MAX_TEXT_LENGTH);
  }
  if (record !== undefined) {
    if (typeof record !== 'number' || !Number.isInteger(record) || record < 0) return undefined;
    out.record = record;
  }
  if (path !== undefined) {
    if (typeof path !== 'string') return undefined;
    out.path = truncate(path, MAX_TEXT_LENGTH);
  }
  if (maskedValue !== undefined) {
    if (typeof maskedValue !== 'string') return undefined;
    out.maskedValue = truncate(maskedValue, MAX_MASKED_LENGTH);
  }
  if (note !== undefined) {
    if (typeof note !== 'string') return undefined;
    out.note = truncate(note, MAX_TEXT_LENGTH);
  }
  if (category !== undefined) {
    if (typeof category !== 'string') return undefined;
    out.category = truncate(category, 128);
  }
  if (confidence !== undefined) {
    if (typeof confidence !== 'number' || !(confidence >= 0 && confidence <= 1)) return undefined;
    out.confidence = Math.round(confidence * 100) / 100;
  }
  if (related !== undefined) {
    if (!Array.isArray(related)) return undefined;
    const locations: EvidenceLocation[] = [];
    for (const r of (related as unknown[]).slice(0, MAX_RELATED)) {
      const loc = normalizeLocation(r);
      if (loc === undefined) return undefined;
      locations.push(loc);
    }
    out.related = locations;
  }
  return out;
}

function normalizeLocation(item: unknown): EvidenceLocation | undefined {
  if (!isRecord(item)) return undefined;
  const out: EvidenceLocation = {};
  const { dataset, record, path } = item;
  if (dataset !== undefined) {
    if (typeof dataset !== 'string') return undefined;
    out.dataset = truncate(dataset, MAX_TEXT_LENGTH);
  }
  if (record !== undefined) {
    if (typeof record !== 'number' || !Number.isInteger(record) || record < 0) return undefined;
    out.record = record;
  }
  if (path !== undefined) {
    if (typeof path !== 'string') return undefined;
    out.path = truncate(path, MAX_TEXT_LENGTH);
  }
  return out;
}

function sortEvidence(evidence: readonly EvidenceInput[]): EvidenceInput[] {
  return [...evidence].sort(
    (a, b) =>
      compareStrings(a.dataset ?? '', b.dataset ?? '') ||
      (a.record ?? -1) - (b.record ?? -1) ||
      compareStrings(a.path ?? '', b.path ?? '') ||
      compareStrings(a.category ?? '', b.category ?? '') ||
      compareStrings(a.note ?? '', b.note ?? '') ||
      compareStrings(a.maskedValue ?? '', b.maskedValue ?? ''),
  );
}

/** Creates an engine. Shorthand for `new Engine(options)`. */
export function createEngine(options?: EngineOptions): Engine {
  return new Engine(options);
}
