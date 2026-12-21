/**
 * Rule pack specification, version 1.0.
 *
 * A pack is a directory of JSON files:
 *
 *     pack.json    manifest (this file's `PackManifest`)
 *     rules.json   declarative rules (no code)
 *     tests.json   test cases: input, context, expected outcomes
 *
 * Packs contain data only. Their rules are declarative, so a pack cannot run
 * code; it can only use check types the host engine has registered.
 */
import type {
  DeclarativeRule,
  EvaluationContext,
  IsoDate,
  JsonObject,
  LifecycleStatus,
  Outcome,
  SemVer,
} from '@worldcheck/core';

export const PACK_SPEC_VERSION = '1.0';

/** A legal or policy text that rules cite. */
export interface PackSource {
  /** Short id that rule references use as `source`, for example `gdpr`. */
  id: string;
  /** Title of the text. */
  title: string;
  /** Official citation, for example the journal it was published in. */
  citation: string;
  /** Link to the official text. */
  url: string;
  /** Language of the text the rules were drafted from. */
  language?: string;
  /** When the text was last consulted. */
  consulted?: IsoDate;
}

/** A review of the pack by a person. */
export interface PackReview {
  reviewer: string;
  role?: string;
  date: IsoDate;
  /** The status the reviewer agreed to: `reviewed` or `approved`. */
  status: 'reviewed' | 'approved';
  notes?: string;
}

export interface PackManifest {
  specVersion: typeof PACK_SPEC_VERSION;
  /** Pack id, for example `gdpr` or `dz-18-07`. Every rule id starts with `<id>.`. */
  id: string;
  version: SemVer;
  title: string;
  description?: string;
  /** Lifecycle of the pack as a whole. No rule may be further along than its pack. */
  status: LifecycleStatus;
  /** `complete`, `partial` or `skeleton`: how much of the source the rules cover. */
  coverage: 'complete' | 'partial' | 'skeleton';
  /** Jurisdiction codes the pack applies to. */
  jurisdictions: string[];
  sources: PackSource[];
  requires?: {
    /** Engine versions the pack works with, for example `>=0.1.0-alpha.0 <1.0.0`. */
    engine?: string;
    /** Check types the rules use; the engine must have them registered. */
    checkTypes?: string[];
  };
  reviews?: PackReview[];
  maintainers?: string[];
  license?: string;
  /** Important limits of the pack, shown to users. */
  notes?: string[];
  files: { rules: string; tests: string };
  /** `sha256:` canonical-JSON hash of each file, by file name. */
  integrity: Record<string, string>;
}

/** One test case of a pack. */
export interface PackTestCase {
  name: string;
  /** Datasets to evaluate. */
  datasets?: { name: string; records: JsonObject[] }[];
  /** Context; `jurisdictions` defaults to the pack's. */
  context?: EvaluationContext;
  /** Expected outcome per rule id. Rules not listed are not checked. */
  expect: Record<string, Outcome>;
}

/** A pack that passed validation. */
export interface LoadedPack {
  manifest: PackManifest;
  rules: DeclarativeRule[];
  tests: PackTestCase[];
  /** `sha256:` hash of the manifest (without `integrity`), rules and tests. */
  digest: string;
}
