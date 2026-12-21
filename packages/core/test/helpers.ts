import type { CodeRule, DeclarativeRule, RuleResult } from '../src/index.js';

export const clock = (): Date => new Date('2026-12-21T09:00:00.000Z');

/** A minimal code rule; override any field. */
export function codeRule(
  id: string,
  result: RuleResult | (() => RuleResult | Promise<RuleResult>) = { outcome: 'pass' },
  extra: Partial<CodeRule> = {},
): CodeRule {
  return {
    id,
    version: '1.0.0',
    domain: 'quality',
    title: `Rule ${id}`,
    severity: 'medium',
    status: 'approved',
    evaluate: typeof result === 'function' ? result : () => result,
    ...extra,
  };
}

/** A minimal declarative rule; override any field. */
export function declarativeRule(
  id: string,
  check: DeclarativeRule['check'],
  extra: Partial<DeclarativeRule> = {},
): DeclarativeRule {
  return {
    id,
    version: '1.0.0',
    domain: 'quality',
    title: `Rule ${id}`,
    severity: 'low',
    status: 'approved',
    check,
    ...extra,
  };
}

export const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
