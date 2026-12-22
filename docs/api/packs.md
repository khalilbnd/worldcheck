---
description: Reference for @worldcheck/packs - loading, validating, pinning, registering and testing rule packs, and the built-in jurisdiction packs.
---

# @worldcheck/packs

The rule pack loader and the built-in jurisdiction packs. A pack is validated
and hash-checked when it is loaded. All built-in packs are **drafts**: no
qualified lawyer has reviewed them, so their rules run only with
`includeDraft: true`.

```ts
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';
import { loadPackDirectory } from '@worldcheck/packs/node'; // Node.js only
```

The pack format, the facts packs use and the review lifecycle are in the
[Rule packs](../guide/rule-packs.md) guide.

## A complete run

```ts
import { Engine, formatReport } from '@worldcheck/core';
import { registerPrivacy } from '@worldcheck/privacy';
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';

const gdpr = loadBuiltinPack('gdpr', { version: '0.1.0' });
const engine = registerPack(registerPrivacy(new Engine()), gdpr); // packs need the personal-data check

const report = await engine.evaluate(
  { datasets: [customers] },
  withPackPins({ jurisdictions: ['EU'], facts }, [gdpr]),
  { includeDraft: true, tags: ['pack:gdpr'] },
);
console.log(formatReport(report));
```

## `loadBuiltinPack()`

```ts
function loadBuiltinPack(id: string, options?: LoadPackOptions): LoadedPack;
const BUILTIN_PACK_IDS: readonly string[]; // ['br-lgpd', 'dz-18-07', 'gdpr', 'us-ca-ccpa']
```

| Pack         | Text                                          | Jurisdiction | Coverage | Rules |
| ------------ | --------------------------------------------- | ------------ | -------- | ----- |
| `gdpr`       | EU General Data Protection Regulation         | `EU`         | partial  | 11    |
| `dz-18-07`   | Algeria Law 18-07 on personal data protection | `DZ`         | partial  | 8     |
| `us-ca-ccpa` | California Consumer Privacy Act               | `US-CA`      | skeleton | 3     |
| `br-lgpd`    | Brazil LGPD                                   | `BR`         | skeleton | 4     |

**Throws** `RangeError` for an id that is not built in, and `PackError` when
the pack does not match `options` (a pinned version or digest).

## `loadPack()`

```ts
function loadPack(input: PackFiles, options?: LoadPackOptions): LoadedPack;

interface PackFiles {
  manifest: string | JsonValue; // pack.json, as text or parsed
  files: Readonly<Record<string, string | JsonValue>>; // rules.json, tests.json, ...
}

interface LoadPackOptions {
  version?: string; // refuse unless the pack is exactly this version
  digest?: string; // refuse unless the pack's digest is exactly this
  checkTypes?: readonly string[]; // check types the engine offers
  engineVersion?: string; // checked against requires.engine; default: this core's version
}
```

Validates a pack from its files without touching the file system, so it works
in browsers. It checks the manifest, every rule (ids start with the pack id,
each cites a source, no rule is further along than the pack), the integrity
hash of each file, the engine version range and the pins.

**Returns** a `LoadedPack`:

```ts
interface LoadedPack {
  manifest: PackManifest;
  rules: DeclarativeRule[]; // each tagged pack:<id>
  tests: PackTestCase[];
  digest: string; // sha256: over the manifest (without integrity), rules and tests
}
```

**Throws** `PackError` listing every problem:

```ts
loadBuiltinPack('gdpr', { version: '9.9.9' });
// PackError: Rule pack "gdpr" is invalid:
// - pinned to version 9.9.9, but the pack is 0.1.0
```

## `loadPackDirectory()`

```ts
// from '@worldcheck/packs/node'
function loadPackDirectory(directory: string, options?: LoadPackOptions): Promise<LoadedPack>;
```

Reads `pack.json` and the files it names from a folder, then calls `loadPack`.
It refuses files larger than 16 MiB and file names that leave the folder.

## `registerPack()`

```ts
function registerPack(engine: Engine, pack: LoadedPack): Engine;
```

Registers a pack's rules. Returns the engine for chaining. The engine must
offer every check type the pack lists in `requires.checkTypes`; the built-in
packs need `fact` (core) and `personal-data` (`registerPrivacy`).

## `withPackPins()`

```ts
function withPackPins(context: EvaluationContext, packs: readonly LoadedPack[]): EvaluationContext;
```

Returns a copy of the context with each pack's version in `pins.rulesets`, so
the report records which pack versions produced it:

```ts
withPackPins({ jurisdictions: ['EU'] }, [gdpr]);
// { jurisdictions: ['EU'], pins: { rulesets: { gdpr: '0.1.0' } } }
```

## `runPackTests()`

```ts
function runPackTests(pack: LoadedPack, createEngine: () => Engine): Promise<PackTestResult[]>;

interface PackTestResult {
  test: string;
  ruleId: string;
  expected: Outcome;
  actual: Outcome | undefined;
  ok: boolean;
}
```

Runs the pack's test cases, drafts included, each on a fresh engine from
`createEngine`, which must offer the check types the pack needs.

```ts
const results = await runPackTests(gdpr, () => registerPrivacy(new Engine()));
results.every((r) => r.ok); // true: 39 expectations for the gdpr pack
```

## Sealing and digests

```ts
function sealPack(
  manifest: PackManifest,
  files: Readonly<Record<string, string | JsonValue>>,
): Record<string, string>;
function packDigest(
  manifest: PackManifest | Record<string, unknown>,
  rules: JsonValue,
  tests: JsonValue,
): string;
function satisfiesRange(version: string, range: string): boolean;
const PACK_SPEC_VERSION = '1.0';
```

`sealPack` computes the `integrity` map to write into `pack.json` after
editing a pack. Hashes are over canonical JSON, so formatting and line endings
do not matter, but any change to content does. `satisfiesRange` checks a
version against space-separated comparators such as `>=1.0.0 <2.0.0`.

## `PackError`

```ts
class PackError extends Error {
  readonly packId: string | undefined;
  readonly problems: readonly string[];
}
```
