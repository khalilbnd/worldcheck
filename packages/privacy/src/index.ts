import type { Engine } from '@worldcheck/core';
import { privacyRules, type PrivacyOptions } from './rules.js';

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

/** Adds the privacy rules to an engine. Returns the engine for chaining. */
export function registerPrivacy(engine: Engine, options: PrivacyOptions = {}): Engine {
  engine.registry.registerAll(privacyRules(options));
  return engine;
}
