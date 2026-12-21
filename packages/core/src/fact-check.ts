/**
 * Conditions on facts, and the `fact` check type.
 *
 * Rule packs state most organizational requirements as conditions on facts
 * the user supplies in the context, for example "a retention period is
 * defined" or "transfers abroad have an authorization reference". A missing
 * fact always gives `unknown`, naming the fact.
 */
import { canonicalJson } from './canonical-json.js';
import { FACT_KEY_PATTERN } from './facts.js';
import { defineCheck, Params } from './checks.js';
import type { JsonValue, RuleExecutionContext, RuleResult } from './types.js';

/** A test on one fact. With no test given, the fact must be present. */
export interface FactCondition {
  fact: string;
  equals?: JsonValue;
  in?: JsonValue[];
  min?: number;
  max?: number;
  /** Text or list that is not empty (after trimming text). */
  nonEmpty?: boolean;
}

export type FactConditionResult =
  | { status: 'met' | 'unmet'; description: string }
  | { status: 'missing'; fact: string; description: string };

const TESTS = ['equals', 'in', 'min', 'max', 'nonEmpty'] as const;

/** Validates a condition object; returns problems (empty when valid). */
export function factConditionProblems(raw: unknown, label: string): string[] {
  const problems: string[] = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return [`"${label}" must be an object with a "fact"`];
  }
  const c = raw as Record<string, unknown>;
  for (const key of Object.keys(c)) {
    if (key !== 'fact' && !(TESTS as readonly string[]).includes(key)) {
      problems.push(`${label}: unknown parameter "${key}"`);
    }
  }
  if (typeof c['fact'] !== 'string' || !FACT_KEY_PATTERN.test(c['fact'])) {
    problems.push(`${label}: "fact" must be a fact key such as privacy.retentionDays`);
  }
  if (c['in'] !== undefined && (!Array.isArray(c['in']) || c['in'].length === 0)) {
    problems.push(`${label}: "in" must be a non-empty list`);
  }
  for (const bound of ['min', 'max'] as const) {
    if (c[bound] !== undefined && (typeof c[bound] !== 'number' || !Number.isFinite(c[bound]))) {
      problems.push(`${label}: "${bound}" must be a number`);
    }
  }
  if (c['nonEmpty'] !== undefined && c['nonEmpty'] !== true) {
    problems.push(`${label}: "nonEmpty" must be true when given`);
  }
  const kinds = [
    c['equals'] !== undefined,
    c['in'] !== undefined,
    c['min'] !== undefined || c['max'] !== undefined,
    c['nonEmpty'] !== undefined,
  ].filter(Boolean).length;
  if (kinds > 1) problems.push(`${label}: give one of "equals", "in", "min"/"max" or "nonEmpty"`);
  return problems;
}

function describe(c: FactCondition): string {
  if (c.equals !== undefined) return `${c.fact} is ${canonicalJson(c.equals)}`;
  if (c.in !== undefined)
    return `${c.fact} is one of ${c.in.map((v) => canonicalJson(v)).join(', ')}`;
  if (c.min !== undefined && c.max !== undefined) {
    return `${c.fact} is between ${c.min} and ${c.max}`;
  }
  if (c.min !== undefined) return `${c.fact} is at least ${c.min}`;
  if (c.max !== undefined) return `${c.fact} is at most ${c.max}`;
  if (c.nonEmpty === true) return `${c.fact} is recorded`;
  return `${c.fact} is supplied`;
}

/** Evaluates a (validated) condition against the context's facts. */
export function evaluateFactCondition(
  condition: FactCondition,
  ctx: Pick<RuleExecutionContext, 'fact'>,
): FactConditionResult {
  const description = describe(condition);
  const value = ctx.fact(condition.fact);
  if (value === undefined) return { status: 'missing', fact: condition.fact, description };
  let met: boolean;
  if (condition.equals !== undefined) {
    met = canonicalJson(value) === canonicalJson(condition.equals);
  } else if (condition.in !== undefined) {
    const wanted = canonicalJson(value);
    met = condition.in.some((v) => canonicalJson(v) === wanted);
  } else if (condition.min !== undefined || condition.max !== undefined) {
    met =
      typeof value === 'number' &&
      (condition.min === undefined || value >= condition.min) &&
      (condition.max === undefined || value <= condition.max);
  } else if (condition.nonEmpty === true) {
    met =
      (typeof value === 'string' && value.trim() !== '') ||
      (Array.isArray(value) && value.length > 0);
  } else {
    met = true;
  }
  return { status: met ? 'met' : 'unmet', description };
}

/** Turns a condition result into a rule result for the condition that must hold. */
export function factResult(result: FactConditionResult): RuleResult {
  switch (result.status) {
    case 'missing':
      return {
        outcome: 'unknown',
        message: `Required fact was not supplied: ${result.fact}`,
        missingFacts: [result.fact],
      };
    case 'met':
      return { outcome: 'pass', message: `Met: ${result.description}.` };
    case 'unmet':
      return { outcome: 'fail', message: `Not met: ${result.description}.` };
  }
}

/**
 * Applies an optional `when` condition, then the main condition. `when`
 * not met gives `not_applicable`; a missing `when` fact gives `unknown`.
 */
export function conditionalFactResult(
  ctx: Pick<RuleExecutionContext, 'fact'>,
  condition: FactCondition,
  when: FactCondition | undefined,
): RuleResult {
  if (when !== undefined) {
    const w = evaluateFactCondition(when, ctx);
    if (w.status === 'missing') {
      return {
        outcome: 'unknown',
        message: `Cannot tell whether the rule applies: ${w.fact} was not supplied.`,
        missingFacts: [w.fact],
      };
    }
    if (w.status === 'unmet') {
      return { outcome: 'not_applicable', message: `Applies only when ${w.description}.` };
    }
  }
  return factResult(evaluateFactCondition(condition, ctx));
}

/** Reads `when` and a condition from check parameters into `problems`. */
export function readFactCondition(
  p: Params,
  raw: unknown,
  label: string,
): FactCondition | undefined {
  const problems = factConditionProblems(raw, label);
  for (const problem of problems) p.problem(problem);
  return problems.length === 0 ? (raw as FactCondition) : undefined;
}

/**
 * `fact`: a condition on a supplied fact, for example
 * `{ "type": "fact", "fact": "privacy.retentionDays", "min": 1 }`, optionally
 * only `when` another condition holds.
 */
export const factCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['fact', ...TESTS, 'when']);
    const condition: Record<string, JsonValue> = {};
    for (const key of ['fact', ...TESTS]) {
      const v = p.raw(key);
      if (v !== undefined) condition[key] = v;
    }
    const main = readFactCondition(p, condition, 'condition');
    const rawWhen = p.raw('when');
    const when = rawWhen === undefined ? undefined : readFactCondition(p, rawWhen, 'when');
    p.done();
    return { condition: main as FactCondition, when };
  },
  run(params, ctx) {
    return conditionalFactResult(ctx, params.condition, params.when);
  },
});
