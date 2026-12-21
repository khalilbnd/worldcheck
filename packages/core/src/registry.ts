import { DependencyCycleError, DuplicateRuleError, VersionPinError } from './errors.js';
import { compareSemver } from './semver.js';
import type { EvaluationContext, IsoDate, Rule, RuleId, RuleMetadata, SemVer } from './types.js';
import { validateRule } from './validate.js';

/** Filter for selecting rules from a registry. */
export interface RuleSelector {
  /** Only rules in these domains. */
  domains?: readonly string[];
  /** Only these rule ids. */
  ruleIds?: readonly RuleId[];
  /** Only rules carrying at least one of these tags. */
  tags?: readonly string[];
  /** Exact versions to use, by rule id. Other rules use their latest version. */
  pins?: Readonly<Record<RuleId, SemVer>>;
}

/** Result of checking whether a rule applies to a context. */
export type ApplicabilityResult =
  | { status: 'applicable' }
  | {
      status: 'not_applicable';
      code: 'out_of_scope' | 'not_yet_effective' | 'no_longer_effective';
      detail: string;
    }
  | { status: 'unknown'; missing: string[]; detail: string };

/**
 * Decides whether a rule applies to a context on a given date.
 * A restriction the context cannot answer yields `unknown`, never `applicable`.
 */
export function assessApplicability(
  rule: Readonly<RuleMetadata>,
  context: Readonly<EvaluationContext>,
  asOf: IsoDate,
): ApplicabilityResult {
  if (rule.effectiveFrom !== undefined && asOf < rule.effectiveFrom) {
    return {
      status: 'not_applicable',
      code: 'not_yet_effective',
      detail: `Rule takes effect on ${rule.effectiveFrom}; evaluated as of ${asOf}`,
    };
  }
  if (rule.effectiveUntil !== undefined && asOf > rule.effectiveUntil) {
    return {
      status: 'not_applicable',
      code: 'no_longer_effective',
      detail: `Rule ceased to apply after ${rule.effectiveUntil}; evaluated as of ${asOf}`,
    };
  }
  const a = rule.applicability;
  if (a === undefined) return { status: 'applicable' };

  const missing: string[] = [];
  const mismatches: string[] = [];
  const checkList = (
    name: 'jurisdictions' | 'industries' | 'purposes',
    contextKey: string,
    supplied: readonly string[] | undefined,
  ): void => {
    const required = a[name];
    if (required === undefined || required.length === 0) return;
    if (supplied === undefined || supplied.length === 0) {
      missing.push(contextKey);
      return;
    }
    if (!required.some((r) => supplied.includes(r))) {
      mismatches.push(`${name} [${supplied.join(', ')}] not in [${required.join(', ')}]`);
    }
  };
  checkList('jurisdictions', 'jurisdictions', context.jurisdictions);
  checkList(
    'industries',
    'industry',
    context.industry === undefined ? undefined : [context.industry],
  );
  checkList('purposes', 'purpose', context.purpose === undefined ? undefined : [context.purpose]);

  // A definite mismatch settles it even if other fields are missing.
  if (mismatches.length > 0) {
    return { status: 'not_applicable', code: 'out_of_scope', detail: mismatches.join('; ') };
  }
  if (missing.length > 0) {
    return {
      status: 'unknown',
      missing,
      detail: `Applicability depends on context not supplied: ${missing.join(', ')}`,
    };
  }
  return { status: 'applicable' };
}

/**
 * Holds rules by id and version. Validates rules on registration and
 * rejects dependency cycles.
 */
export class RuleRegistry {
  /** id -> versions sorted ascending */
  readonly #rules = new Map<RuleId, Rule[]>();

  /** Number of registered rule versions. */
  get size(): number {
    let n = 0;
    for (const versions of this.#rules.values()) n += versions.length;
    return n;
  }

  /**
   * Validates and registers a rule.
   *
   * @throws RuleValidationError, DuplicateRuleError or DependencyCycleError.
   */
  register(input: Rule): Rule {
    const rule = validateRule(input);
    const versions = this.#rules.get(rule.id) ?? [];
    if (versions.some((r) => r.version === rule.version)) {
      throw new DuplicateRuleError(rule.id, rule.version);
    }
    const cycle = this.#findCycle(rule);
    if (cycle !== undefined) throw new DependencyCycleError(cycle);
    versions.push(rule);
    versions.sort((x, y) => compareSemver(x.version, y.version));
    this.#rules.set(rule.id, versions);
    return rule;
  }

  /** Registers several rules; stops at the first invalid one. */
  registerAll(rules: Iterable<Rule>): void {
    for (const rule of rules) this.register(rule);
  }

  /** Removes one version, or every version when `version` is omitted. */
  unregister(id: RuleId, version?: SemVer): boolean {
    const versions = this.#rules.get(id);
    if (versions === undefined) return false;
    if (version === undefined) return this.#rules.delete(id);
    const i = versions.findIndex((r) => r.version === version);
    if (i < 0) return false;
    versions.splice(i, 1);
    if (versions.length === 0) this.#rules.delete(id);
    return true;
  }

  /** Returns an exact version, or the latest version when `version` is omitted. */
  get(id: RuleId, version?: SemVer): Rule | undefined {
    const versions = this.#rules.get(id);
    if (versions === undefined) return undefined;
    if (version === undefined) return versions[versions.length - 1];
    return versions.find((r) => r.version === version);
  }

  has(id: RuleId, version?: SemVer): boolean {
    return this.get(id, version) !== undefined;
  }

  /** Registered versions of a rule, ascending. */
  versions(id: RuleId): SemVer[] {
    return (this.#rules.get(id) ?? []).map((r) => r.version);
  }

  /** Latest version of every rule, sorted by id. */
  list(): Rule[] {
    return [...this.#rules.keys()].sort().map((id) => this.get(id) as Rule);
  }

  /**
   * Selects one version per rule id, sorted by id.
   *
   * @throws VersionPinError when a pinned version is not registered.
   */
  select(selector: RuleSelector = {}): Rule[] {
    const pins = selector.pins ?? {};
    for (const [id, version] of Object.entries(pins)) {
      if (this.#rules.has(id) && !this.has(id, version)) {
        throw new VersionPinError(
          `Rule "${id}" is pinned to ${version}, but only ${this.versions(id).join(', ')} are registered`,
        );
      }
    }
    const out: Rule[] = [];
    for (const id of [...this.#rules.keys()].sort()) {
      if (selector.ruleIds !== undefined && !selector.ruleIds.includes(id)) continue;
      const pinned = Object.prototype.hasOwnProperty.call(pins, id) ? pins[id] : undefined;
      const rule = this.get(id, pinned);
      if (rule === undefined) continue;
      if (selector.domains !== undefined && !selector.domains.includes(rule.domain)) continue;
      if (
        selector.tags !== undefined &&
        !(rule.tags ?? []).some((t) => selector.tags?.includes(t) === true)
      ) {
        continue;
      }
      out.push(rule);
    }
    return out;
  }

  /** Latest rules that apply to a context on a date (applicability `applicable`). */
  applicable(context: Readonly<EvaluationContext>, asOf: IsoDate, selector?: RuleSelector): Rule[] {
    return this.select(selector).filter(
      (r) => assessApplicability(r, context, asOf).status === 'applicable',
    );
  }

  /**
   * Looks for a cycle that adding `candidate` would close. Edges come from
   * every registered version, so no combination of versions can cycle.
   */
  #findCycle(candidate: Rule): string[] | undefined {
    const edges = (id: RuleId): RuleId[] => {
      const set = new Set<RuleId>();
      for (const r of this.#rules.get(id) ?? []) for (const d of r.dependsOn ?? []) set.add(d);
      if (id === candidate.id) for (const d of candidate.dependsOn ?? []) set.add(d);
      return [...set].sort();
    };
    const path: RuleId[] = [candidate.id];
    const visited = new Set<RuleId>();
    const dfs = (id: RuleId): string[] | undefined => {
      for (const next of edges(id)) {
        if (next === candidate.id) return [...path, next];
        if (visited.has(next)) continue;
        visited.add(next);
        path.push(next);
        const found = dfs(next);
        if (found !== undefined) return found;
        path.pop();
      }
      return undefined;
    };
    return dfs(candidate.id);
  }
}
