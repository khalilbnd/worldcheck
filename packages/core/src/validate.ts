import { ContextValidationError, RuleValidationError, type ValidationIssue } from './errors.js';
import { FACT_KEY_PATTERN } from './facts.js';
import { isSemver } from './semver.js';
import type {
  EvaluationContext,
  JsonObject,
  JsonValue,
  LifecycleStatus,
  Rule,
  Severity,
} from './types.js';

/** Pattern of a valid rule id. */
export const RULE_ID_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\.[a-z0-9]+(?:[-_][a-z0-9]+)*)*$/;
const DOMAIN_PATTERN = /^[a-z][a-z0-9-]*$/;
const CHECK_TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const SEVERITIES: readonly Severity[] = ['info', 'low', 'medium', 'high', 'critical'];
export const LIFECYCLE_STATUSES: readonly LifecycleStatus[] = [
  'draft',
  'reviewed',
  'approved',
  'deprecated',
];

/** Upper bound for a rule's `timeoutMs`. */
export const MAX_RULE_TIMEOUT_MS = 600_000;
/** Limits that keep declarative check parameters small and shallow. */
const MAX_CHECK_DEPTH = 32;
const MAX_CHECK_NODES = 10_000;

const KNOWN_RULE_KEYS = new Set([
  'id',
  'version',
  'domain',
  'title',
  'description',
  'severity',
  'status',
  'applicability',
  'effectiveFrom',
  'effectiveUntil',
  'references',
  'remediation',
  'requires',
  'dependsOn',
  'timeoutMs',
  'tags',
  'replacedBy',
  'check',
  'evaluate',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for a real calendar date in `YYYY-MM-DD` form. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

class Issues {
  readonly list: ValidationIssue[] = [];
  add(path: string, message: string): void {
    this.list.push({ path, message });
  }
}

function checkString(
  issues: Issues,
  obj: Record<string, unknown>,
  key: string,
  opts: { required: boolean; pattern?: RegExp; maxLength?: number },
): void {
  const value = obj[key];
  if (value === undefined) {
    if (opts.required) issues.add(key, 'is required');
    return;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    issues.add(key, 'must be a non-empty string');
    return;
  }
  if (value.length > (opts.maxLength ?? 10_000)) issues.add(key, 'is too long');
  else if (opts.pattern !== undefined && !opts.pattern.test(value))
    issues.add(key, `must match ${String(opts.pattern)}`);
}

function checkStringArray(issues: Issues, value: unknown, path: string, pattern?: RegExp): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    issues.add(path, 'must be an array of strings');
    return;
  }
  value.forEach((item, i) => {
    if (typeof item !== 'string' || item === '')
      issues.add(`${path}[${i}]`, 'must be a non-empty string');
    else if (pattern !== undefined && !pattern.test(item))
      issues.add(`${path}[${i}]`, `must match ${String(pattern)}`);
  });
}

/**
 * Validates that a value is JSON data within size and depth limits and has
 * no prototype-polluting keys. Returns a null-prototype deep copy.
 */
function cloneJsonParameters(value: unknown, issues: Issues, path: string): JsonValue | undefined {
  let nodes = 0;
  const visit = (v: unknown, p: string, depth: number): JsonValue | undefined => {
    if (++nodes > MAX_CHECK_NODES) {
      issues.add(path, `has more than ${MAX_CHECK_NODES} values`);
      return undefined;
    }
    if (depth > MAX_CHECK_DEPTH) {
      issues.add(p, `is nested deeper than ${MAX_CHECK_DEPTH} levels`);
      return undefined;
    }
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') {
      if (Number.isFinite(v)) return v;
      issues.add(p, 'must be a finite number');
      return undefined;
    }
    if (Array.isArray(v)) {
      const out: JsonValue[] = [];
      v.forEach((item, i) => {
        const c = visit(item, `${p}[${i}]`, depth + 1);
        if (c !== undefined) out.push(c);
      });
      return out;
    }
    if (
      isRecord(v) &&
      (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)
    ) {
      const out = Object.create(null) as JsonObject;
      for (const key of Object.keys(v)) {
        const keyPath = p === '' ? key : `${p}.${key}`;
        if (FORBIDDEN_KEYS.has(key)) {
          issues.add(keyPath, 'is a forbidden key');
          continue;
        }
        const c = visit(v[key], keyPath, depth + 1);
        if (c !== undefined) out[key] = c;
      }
      return out;
    }
    issues.add(p, 'must be JSON data');
    return undefined;
  };
  return visit(value, path, 0);
}

/**
 * Validates a rule definition and returns a frozen copy. Declarative check
 * parameters are deep-copied; a code rule's `evaluate` function is kept.
 *
 * @throws RuleValidationError listing every problem found.
 */
export function validateRule(input: unknown): Rule {
  const issues = new Issues();
  if (!isRecord(input)) {
    throw new RuleValidationError(undefined, [{ path: '', message: 'must be an object' }]);
  }
  const id = typeof input['id'] === 'string' ? input['id'] : undefined;

  for (const key of Object.keys(input)) {
    if (!KNOWN_RULE_KEYS.has(key)) issues.add(key, 'is not a known rule property');
  }
  checkString(issues, input, 'id', { required: true, pattern: RULE_ID_PATTERN, maxLength: 128 });
  checkString(issues, input, 'version', { required: true });
  if (typeof input['version'] === 'string' && !isSemver(input['version'])) {
    issues.add('version', 'must be a semantic version');
  }
  checkString(issues, input, 'domain', { required: true, pattern: DOMAIN_PATTERN, maxLength: 64 });
  checkString(issues, input, 'title', { required: true, maxLength: 300 });
  checkString(issues, input, 'description', { required: false });
  checkString(issues, input, 'remediation', { required: false });

  if (!SEVERITIES.includes(input['severity'] as Severity)) {
    issues.add('severity', `must be one of ${SEVERITIES.join(', ')}`);
  }
  if (!LIFECYCLE_STATUSES.includes(input['status'] as LifecycleStatus)) {
    issues.add('status', `must be one of ${LIFECYCLE_STATUSES.join(', ')}`);
  }

  const applicability = input['applicability'];
  if (applicability !== undefined) {
    if (!isRecord(applicability)) issues.add('applicability', 'must be an object');
    else {
      for (const key of Object.keys(applicability)) {
        if (!['jurisdictions', 'industries', 'purposes'].includes(key)) {
          issues.add(`applicability.${key}`, 'is not a known applicability property');
        }
      }
      checkStringArray(issues, applicability['jurisdictions'], 'applicability.jurisdictions');
      checkStringArray(issues, applicability['industries'], 'applicability.industries');
      checkStringArray(issues, applicability['purposes'], 'applicability.purposes');
    }
  }

  for (const key of ['effectiveFrom', 'effectiveUntil'] as const) {
    if (input[key] !== undefined && !isIsoDate(input[key])) {
      issues.add(key, 'must be a valid date in YYYY-MM-DD form');
    }
  }
  if (
    isIsoDate(input['effectiveFrom']) &&
    isIsoDate(input['effectiveUntil']) &&
    input['effectiveFrom'] > input['effectiveUntil']
  ) {
    issues.add('effectiveUntil', 'must not be before effectiveFrom');
  }

  const references = input['references'];
  if (references !== undefined) {
    if (!Array.isArray(references)) issues.add('references', 'must be an array');
    else
      references.forEach((ref, i) => {
        if (!isRecord(ref)) {
          issues.add(`references[${i}]`, 'must be an object');
          return;
        }
        checkString(issues, ref, 'source', { required: true });
        for (const k of ['citation', 'title', 'url'] as const) {
          if (ref[k] !== undefined && typeof ref[k] !== 'string') {
            issues.add(`references[${i}].${k}`, 'must be a string');
          }
        }
      });
  }

  const requires = input['requires'];
  if (requires !== undefined) {
    if (!isRecord(requires)) issues.add('requires', 'must be an object');
    else checkStringArray(issues, requires['facts'], 'requires.facts', FACT_KEY_PATTERN);
  }

  checkStringArray(issues, input['dependsOn'], 'dependsOn', RULE_ID_PATTERN);
  if (Array.isArray(input['dependsOn']) && id !== undefined && input['dependsOn'].includes(id)) {
    issues.add('dependsOn', 'must not contain the rule itself');
  }
  checkStringArray(issues, input['tags'], 'tags');
  checkStringArray(issues, input['replacedBy'], 'replacedBy', RULE_ID_PATTERN);

  const timeout = input['timeoutMs'];
  if (
    timeout !== undefined &&
    (typeof timeout !== 'number' ||
      !Number.isInteger(timeout) ||
      timeout < 1 ||
      timeout > MAX_RULE_TIMEOUT_MS)
  ) {
    issues.add('timeoutMs', `must be an integer from 1 to ${MAX_RULE_TIMEOUT_MS}`);
  }

  const hasCheck = input['check'] !== undefined;
  const hasEvaluate = input['evaluate'] !== undefined;
  let check: JsonValue | undefined;
  if (hasCheck === hasEvaluate) {
    issues.add('check', 'a rule needs exactly one of "check" or "evaluate"');
  } else if (hasCheck) {
    const rawCheck = input['check'];
    if (!isRecord(rawCheck)) issues.add('check', 'must be an object');
    else {
      checkString(issues, rawCheck, 'type', {
        required: true,
        pattern: CHECK_TYPE_PATTERN,
        maxLength: 64,
      });
      check = cloneJsonParameters(rawCheck, issues, 'check');
    }
  } else if (typeof input['evaluate'] !== 'function') {
    issues.add('evaluate', 'must be a function');
  }

  if (issues.list.length > 0) throw new RuleValidationError(id, issues.list);

  // Copy the metadata (JSON data) so later changes by the caller have no effect.
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (key === 'check' || key === 'evaluate') continue;
    copy[key] = structuredCopy(input[key]);
  }
  if (hasCheck) copy['check'] = deepFreeze(check);
  else copy['evaluate'] = input['evaluate'];
  return Object.freeze(copy) as unknown as Rule;
}

function structuredCopy(value: unknown): unknown {
  if (Array.isArray(value)) return Object.freeze(value.map(structuredCopy));
  if (isRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (!FORBIDDEN_KEYS.has(key)) out[key] = structuredCopy(value[key]);
    }
    return Object.freeze(out);
  }
  return value;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/**
 * Validates an evaluation context.
 *
 * @throws ContextValidationError listing every problem found.
 */
export function validateContext(input: unknown): EvaluationContext {
  const issues = new Issues();
  if (!isRecord(input)) {
    throw new ContextValidationError([{ path: '', message: 'must be an object' }]);
  }
  const known = ['jurisdictions', 'industry', 'purpose', 'facts', 'asOf', 'pins'];
  for (const key of Object.keys(input)) {
    if (!known.includes(key)) issues.add(key, 'is not a known context property');
  }
  checkStringArray(issues, input['jurisdictions'], 'jurisdictions');
  checkString(issues, input, 'industry', { required: false });
  checkString(issues, input, 'purpose', { required: false });
  if (input['asOf'] !== undefined && !isIsoDate(input['asOf'])) {
    issues.add('asOf', 'must be a valid date in YYYY-MM-DD form');
  }
  if (input['facts'] !== undefined && !isRecord(input['facts'])) {
    issues.add('facts', 'must be an object');
  }
  const pins = input['pins'];
  if (pins !== undefined) {
    if (!isRecord(pins)) issues.add('pins', 'must be an object');
    else {
      if (
        pins['engine'] !== undefined &&
        (typeof pins['engine'] !== 'string' || !isSemver(pins['engine']))
      ) {
        issues.add('pins.engine', 'must be a semantic version');
      }
      for (const group of ['rules', 'rulesets'] as const) {
        const g = pins[group];
        if (g === undefined) continue;
        if (!isRecord(g)) {
          issues.add(`pins.${group}`, 'must be an object');
          continue;
        }
        for (const [k, v] of Object.entries(g)) {
          if (FORBIDDEN_KEYS.has(k)) issues.add(`pins.${group}.${k}`, 'is a forbidden key');
          else if (typeof v !== 'string' || !isSemver(v)) {
            issues.add(`pins.${group}.${k}`, 'must be a semantic version');
          }
        }
      }
    }
  }
  if (issues.list.length > 0) throw new ContextValidationError(issues.list);
  // A null-prototype deep copy: the caller's objects are never shared or frozen.
  const copy = cloneJsonParameters(input, issues, '');
  if (issues.list.length > 0) throw new ContextValidationError(issues.list);
  return copy as unknown as EvaluationContext;
}
