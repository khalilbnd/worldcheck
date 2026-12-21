/** The packs that ship with this package, as raw files for `loadPack`. */
import brLgpdManifest from '../packs/br-lgpd/pack.json' with { type: 'json' };
import brLgpdRules from '../packs/br-lgpd/rules.json' with { type: 'json' };
import brLgpdTests from '../packs/br-lgpd/tests.json' with { type: 'json' };
import dzManifest from '../packs/dz-18-07/pack.json' with { type: 'json' };
import dzRules from '../packs/dz-18-07/rules.json' with { type: 'json' };
import dzTests from '../packs/dz-18-07/tests.json' with { type: 'json' };
import gdprManifest from '../packs/gdpr/pack.json' with { type: 'json' };
import gdprRules from '../packs/gdpr/rules.json' with { type: 'json' };
import gdprTests from '../packs/gdpr/tests.json' with { type: 'json' };
import caManifest from '../packs/us-ca-ccpa/pack.json' with { type: 'json' };
import caRules from '../packs/us-ca-ccpa/rules.json' with { type: 'json' };
import caTests from '../packs/us-ca-ccpa/tests.json' with { type: 'json' };
import type { JsonValue } from '@worldcheck/core';
import { loadPack, type LoadPackOptions, type PackFiles } from './loader.js';
import type { LoadedPack } from './spec.js';

const files = (manifest: unknown, rules: unknown, tests: unknown): PackFiles => ({
  manifest: manifest as JsonValue,
  files: { 'rules.json': rules as JsonValue, 'tests.json': tests as JsonValue },
});

/** Raw files of the built-in packs, by pack id. */
export const BUILTIN_PACK_FILES: Readonly<Record<string, PackFiles>> = {
  'br-lgpd': files(brLgpdManifest, brLgpdRules, brLgpdTests),
  'dz-18-07': files(dzManifest, dzRules, dzTests),
  gdpr: files(gdprManifest, gdprRules, gdprTests),
  'us-ca-ccpa': files(caManifest, caRules, caTests),
};

export const BUILTIN_PACK_IDS: readonly string[] = Object.keys(BUILTIN_PACK_FILES).sort();

/** Loads (and so validates and hash-checks) a built-in pack. */
export function loadBuiltinPack(id: string, options: LoadPackOptions = {}): LoadedPack {
  const pack = Object.prototype.hasOwnProperty.call(BUILTIN_PACK_FILES, id)
    ? BUILTIN_PACK_FILES[id]
    : undefined;
  if (pack === undefined) {
    throw new RangeError(
      `No built-in rule pack "${id}". Available: ${BUILTIN_PACK_IDS.join(', ')}`,
    );
  }
  return loadPack(pack, options);
}
