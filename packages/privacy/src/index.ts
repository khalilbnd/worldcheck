import type { Engine } from '@worldcheck/core';
import { personalDataCheck } from './personal-data-check.js';
import { privacyRules, type PrivacyOptions } from './rules.js';

export { personalDataCheck } from './personal-data-check.js';

export {
  CLASSIFICATION_ORDER,
  PII_CATEGORIES,
  detectCached,
  detectPersonalData,
  looksLikeCardNumber,
  looksLikePhone,
  maxClassification,
  type CategoryMatch,
  type Classification,
  type DetectionOptions,
  type DetectionResult,
  type EmbeddedMatch,
  type FieldDetection,
  type PiiCategory,
  type Sensitivity,
} from './detect.js';
export {
  MIN_PSEUDONYM_KEY_LENGTH,
  maskDataset,
  maskFor,
  pseudonymize,
  type MaskDatasetOptions,
  type MaskStrategy,
} from './mask.js';
export {
  PRIVACY_RULES_VERSION,
  PRIVACY_RULE_IDS,
  privacyRules,
  type PrivacyOptions,
} from './rules.js';

/** Adds the privacy rules and the `personal-data` check type to an engine. Returns the engine for chaining. */
export function registerPrivacy(engine: Engine, options: PrivacyOptions = {}): Engine {
  if (!engine.checkTypes().includes('personal-data')) {
    engine.registerCheckType('personal-data', personalDataCheck(options.detection));
  }
  engine.registry.registerAll(privacyRules(options));
  return engine;
}
