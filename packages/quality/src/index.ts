import type { Engine } from '@worldcheck/core';
import { jsonSchemaCheck } from './json-schema.js';
import { qualityRules, type QualityOptions } from './rules.js';

export { jsonSchemaCheck, screenSchema } from './json-schema.js';
export {
  QUALITY_RULES_VERSION,
  QUALITY_RULE_IDS,
  qualityRules,
  type QualityOptions,
} from './rules.js';
export { nameTokens } from '@worldcheck/core';

/**
 * Adds the quality rules and the `json-schema` check type to an engine.
 * Returns the engine for chaining.
 */
export function registerQuality(engine: Engine, options: QualityOptions = {}): Engine {
  if (!engine.checkTypes().includes('json-schema'))
    engine.registerCheckType('json-schema', jsonSchemaCheck);
  engine.registry.registerAll(qualityRules(options));
  return engine;
}
