import type { Engine } from '@worldcheck/core';
import { integrityRules } from './rules.js';

export {
  INTEGRITY_RULES_VERSION,
  INTEGRITY_RULE_IDS,
  checksumForField,
  datePairs,
  inferRelations,
  integrityRules,
  totalsFields,
  type InferredRelation,
} from './rules.js';

/** Adds the integrity rules to an engine. Returns the engine for chaining. */
export function registerIntegrity(engine: Engine): Engine {
  engine.registry.registerAll(integrityRules());
  return engine;
}
