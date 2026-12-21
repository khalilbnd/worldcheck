/**
 * Validating loader for rule packs.
 *
 * `loadPack` checks, and refuses the pack with every problem listed if any
 * check fails:
 * - the manifest shape, pack id, version and lifecycle (a `reviewed` or
 *   `approved` pack needs a matching review);
 * - file hashes against `integrity` (canonical JSON, so line endings and
 *   formatting do not matter, any change to content does);
 * - each rule: valid declarative rule, id prefixed with the pack id, at least
 *   one reference that names a manifest source and has a citation, status
 *   not further along than the pack, jurisdictions within the pack's;
 * - tests: valid cases, and every rule covered by at least one case;
 * - optional pins: exact version and digest.
 *
 * Input is parsed with the core's safe JSON parser (size and depth limits,
 * no prototype pollution). The loader never reads files itself; see
 * `@worldcheck/packs/node` for that.
 */
import {
  ENGINE_VERSION,
  canonicalHash,
  compareSemver,
  isSemver,
  parseJson,
  validateRule,
  type DeclarativeRule,
  type JsonValue,
  type LifecycleStatus,
} from '@worldcheck/core';
import {
  PACK_SPEC_VERSION,
  type LoadedPack,
  type PackManifest,
  type PackTestCase,
} from './spec.js';

/** A pack that failed validation. `problems` lists every issue found. */
export class PackError extends Error {
  readonly packId: string | undefined;
  readonly problems: readonly string[];
  constructor(packId: string | undefined, problems: readonly string[]) {
    super(
      `Rule pack${packId === undefined ? '' : ` "${packId}"`} is invalid:\n- ${problems.join('\n- ')}`,
    );
    this.name = 'PackError';
    this.packId = packId;
    this.problems = problems;
  }
}

export interface PackFiles {
  /** Contents of `pack.json`, as text or parsed JSON. */
  manifest: string | JsonValue;
  /** Other files by name, as text or parsed JSON. */
  files: Readonly<Record<string, string | JsonValue>>;
}

export interface LoadPackOptions {
  /** Refuse the pack unless its version is exactly this. */
  version?: string;
  /** Refuse the pack unless its digest is exactly this. */
  digest?: string;
  /** Check types the engine offers; rules using others are refused. */
  checkTypes?: readonly string[];
  /** Engine version to check `requires.engine` against. Default: this core's. */
  engineVersion?: string;
}

const PACK_ID = /^[a-z][a-z0-9-]{0,63}$/;
const STATUS_ORDER: readonly LifecycleStatus[] = ['draft', 'reviewed', 'approved'];
const OUTCOMES = ['pass', 'fail', 'unknown', 'not_assessed', 'not_applicable'];
const MAX_RULES = 2_000;
const MAX_TESTS = 2_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parse(
  value: string | JsonValue,
  label: string,
  problems: string[],
): JsonValue | undefined {
  if (typeof value !== 'string') return value;
  try {
    return parseJson(value);
  } catch (error) {
    problems.push(`${label}: ${(error as Error).message}`);
    return undefined;
  }
}

/**
 * Checks a version against a range made of space-separated comparators
 * (`>=1.0.0 <2.0.0`). Supports `>=`, `>`, `<=`, `<` and `=`.
 */
export function satisfiesRange(version: string, range: string): boolean {
  const parts = range.trim().split(/\s+/);
  return parts.every((part) => {
    const m = /^(>=|<=|>|<|=)?(.+)$/.exec(part);
    const target = m?.[2];
    if (m === null || target === undefined || !isSemver(target)) return false;
    const c = compareSemver(version, target);
    switch (m[1]) {
      case '>=':
        return c >= 0;
      case '>':
        return c > 0;
      case '<=':
        return c <= 0;
      case '<':
        return c < 0;
      default:
        return c === 0;
    }
  });
}

function checkManifest(m: Record<string, unknown>, problems: string[]): void {
  const known = [
    'specVersion',
    'id',
    'version',
    'title',
    'description',
    'status',
    'coverage',
    'jurisdictions',
    'sources',
    'requires',
    'reviews',
    'maintainers',
    'license',
    'notes',
    'files',
    'integrity',
  ];
  for (const key of Object.keys(m)) {
    if (!known.includes(key)) problems.push(`manifest: unknown field "${key}"`);
  }
  if (m['specVersion'] !== PACK_SPEC_VERSION) {
    problems.push(`manifest: specVersion must be "${PACK_SPEC_VERSION}"`);
  }
  if (typeof m['id'] !== 'string' || !PACK_ID.test(m['id'])) {
    problems.push('manifest: id must be lower-case letters, digits and hyphens');
  }
  if (typeof m['version'] !== 'string' || !isSemver(m['version']))
    problems.push('manifest: version must be a semantic version');
  if (!isText(m['title'])) problems.push('manifest: title is required');
  if (!['draft', 'reviewed', 'approved', 'deprecated'].includes(m['status'] as string)) {
    problems.push('manifest: status must be draft, reviewed, approved or deprecated');
  }
  if (!['complete', 'partial', 'skeleton'].includes(m['coverage'] as string)) {
    problems.push('manifest: coverage must be complete, partial or skeleton');
  }
  const j = m['jurisdictions'];
  if (!Array.isArray(j) || j.length === 0 || !j.every(isText)) {
    problems.push('manifest: jurisdictions must be a non-empty list');
  }
  const sources = m['sources'];
  if (!Array.isArray(sources) || sources.length === 0) {
    problems.push('manifest: sources must list at least one source');
  } else {
    const ids = new Set<string>();
    sources.forEach((s: unknown, i) => {
      if (!isObject(s)) {
        problems.push(`manifest: sources[${i}] must be an object`);
        return;
      }
      for (const field of ['id', 'title', 'citation', 'url']) {
        if (!isText(s[field])) problems.push(`manifest: sources[${i}].${field} is required`);
      }
      const url = s['url'];
      if (isText(url) && !url.startsWith('https://')) {
        problems.push(`manifest: sources[${i}].url must be an https link`);
      }
      if (
        s['consulted'] !== undefined &&
        !(typeof s['consulted'] === 'string' && ISO_DATE.test(s['consulted']))
      ) {
        problems.push(`manifest: sources[${i}].consulted must be a date`);
      }
      if (typeof s['id'] === 'string') {
        if (ids.has(s['id'])) problems.push(`manifest: duplicate source id "${s['id']}"`);
        ids.add(s['id']);
      }
    });
  }
  const reviews = m['reviews'];
  if (reviews !== undefined) {
    if (!Array.isArray(reviews)) problems.push('manifest: reviews must be a list');
    else
      reviews.forEach((r: unknown, i) => {
        if (
          !isObject(r) ||
          !isText(r['reviewer']) ||
          !(typeof r['date'] === 'string' && ISO_DATE.test(r['date'])) ||
          !['reviewed', 'approved'].includes(r['status'] as string)
        ) {
          problems.push(
            `manifest: reviews[${i}] needs reviewer, date and status reviewed or approved`,
          );
        }
      });
  }
  const status = m['status'];
  const reviewStatuses = Array.isArray(reviews)
    ? reviews.filter(isObject).map((r) => r['status'])
    : [];
  if (status === 'reviewed' && !reviewStatuses.some((s) => s === 'reviewed' || s === 'approved')) {
    problems.push('manifest: a reviewed pack needs a review with status reviewed or approved');
  }
  if (status === 'approved' && !reviewStatuses.includes('approved')) {
    problems.push('manifest: an approved pack needs a review with status approved');
  }
  const files = m['files'];
  if (!isObject(files) || !isText(files['rules']) || !isText(files['tests'])) {
    problems.push('manifest: files.rules and files.tests are required');
  }
  if (!isObject(m['integrity'])) problems.push('manifest: integrity must map file names to hashes');
  const requires = m['requires'];
  if (requires !== undefined) {
    if (!isObject(requires)) problems.push('manifest: requires must be an object');
    else {
      if (requires['engine'] !== undefined && !isText(requires['engine'])) {
        problems.push('manifest: requires.engine must be a version range');
      }
      const ct = requires['checkTypes'];
      if (ct !== undefined && (!Array.isArray(ct) || !ct.every(isText))) {
        problems.push('manifest: requires.checkTypes must be a list of check types');
      }
    }
  }
}

function checkRules(
  raw: JsonValue | undefined,
  manifest: PackManifest,
  options: LoadPackOptions,
  problems: string[],
): DeclarativeRule[] {
  if (!Array.isArray(raw)) {
    problems.push('rules: must be a list of rules');
    return [];
  }
  if (raw.length > MAX_RULES) problems.push(`rules: more than ${MAX_RULES} rules`);
  const sources = new Set(manifest.sources.map((s) => s.id));
  const urls = new Map(manifest.sources.map((s) => [s.id, s.url]));
  const packLevel = STATUS_ORDER.indexOf(manifest.status);
  const out: DeclarativeRule[] = [];
  const ids = new Set<string>();
  raw.slice(0, MAX_RULES).forEach((item, i) => {
    const label = `rules[${i}]${isObject(item) && typeof item['id'] === 'string' ? ` (${item['id']})` : ''}`;
    if (!isObject(item)) {
      problems.push(`${label}: must be an object`);
      return;
    }
    if ('evaluate' in item || !isObject(item['check'])) {
      problems.push(`${label}: pack rules must be declarative (a "check", no code)`);
      return;
    }
    // Defaults the pack provides.
    const applicability = isObject(item['applicability']) ? item['applicability'] : {};
    // References without a link get their source's link, so reports point to the text.
    const references = Array.isArray(item['references'])
      ? item['references'].map((ref) =>
          isObject(ref) &&
          ref['url'] === undefined &&
          typeof ref['source'] === 'string' &&
          urls.has(ref['source'])
            ? { ...ref, url: urls.get(ref['source']) }
            : ref,
        )
      : item['references'];
    const candidate = {
      ...item,
      ...(references === undefined ? {} : { references }),
      applicability: {
        ...applicability,
        jurisdictions: applicability['jurisdictions'] ?? manifest.jurisdictions,
      },
      tags: [...(Array.isArray(item['tags']) ? item['tags'] : []), `pack:${manifest.id}`],
    };
    let rule: DeclarativeRule;
    try {
      rule = validateRule(candidate) as DeclarativeRule;
    } catch (error) {
      problems.push(`${label}: ${(error as Error).message}`);
      return;
    }
    if (!rule.id.startsWith(`${manifest.id}.`)) {
      problems.push(`${label}: rule id must start with "${manifest.id}."`);
    }
    if (ids.has(rule.id)) problems.push(`${label}: duplicate rule id`);
    ids.add(rule.id);
    const refs = rule.references ?? [];
    if (refs.length === 0) problems.push(`${label}: at least one reference is required`);
    for (const ref of refs) {
      if (!sources.has(ref.source)) {
        problems.push(`${label}: reference source "${ref.source}" is not in the manifest sources`);
      }
      if (!isText(ref.citation)) problems.push(`${label}: every reference needs a citation`);
    }
    const level = STATUS_ORDER.indexOf(rule.status);
    if (manifest.status !== 'deprecated' && rule.status !== 'deprecated' && level > packLevel) {
      problems.push(
        `${label}: status "${rule.status}" is further along than the pack ("${manifest.status}")`,
      );
    }
    for (const j of rule.applicability?.jurisdictions ?? []) {
      if (!manifest.jurisdictions.includes(j)) {
        problems.push(`${label}: jurisdiction "${j}" is not one of the pack's`);
      }
    }
    if (options.checkTypes !== undefined && !options.checkTypes.includes(rule.check.type)) {
      problems.push(`${label}: check type "${rule.check.type}" is not available in this engine`);
    }
    const declared = manifest.requires?.checkTypes;
    if (declared !== undefined && !declared.includes(rule.check.type)) {
      problems.push(
        `${label}: check type "${rule.check.type}" is not listed in requires.checkTypes`,
      );
    }
    out.push(rule);
  });
  return out;
}

function checkTests(
  raw: JsonValue | undefined,
  rules: readonly DeclarativeRule[],
  problems: string[],
): PackTestCase[] {
  if (!Array.isArray(raw)) {
    problems.push('tests: must be a list of test cases');
    return [];
  }
  if (raw.length > MAX_TESTS) problems.push(`tests: more than ${MAX_TESTS} cases`);
  const ruleIds = new Set(rules.map((r) => r.id));
  const covered = new Set<string>();
  const out: PackTestCase[] = [];
  raw.slice(0, MAX_TESTS).forEach((item, i) => {
    const label = `tests[${i}]`;
    if (!isObject(item) || !isText(item['name']) || !isObject(item['expect'])) {
      problems.push(`${label}: needs a name and an expect object`);
      return;
    }
    for (const key of Object.keys(item)) {
      if (!['name', 'datasets', 'context', 'expect'].includes(key)) {
        problems.push(`${label}: unknown field "${key}"`);
      }
    }
    for (const [ruleId, outcome] of Object.entries(item['expect'])) {
      if (!ruleIds.has(ruleId)) problems.push(`${label}: expects unknown rule "${ruleId}"`);
      if (!OUTCOMES.includes(outcome as string)) {
        problems.push(`${label}: ${JSON.stringify(outcome)} is not an outcome`);
      }
      covered.add(ruleId);
    }
    const datasets = item['datasets'];
    if (
      datasets !== undefined &&
      !(
        Array.isArray(datasets) &&
        datasets.every((d) => isObject(d) && isText(d['name']) && Array.isArray(d['records']))
      )
    ) {
      problems.push(`${label}: datasets must be a list of { name, records }`);
    }
    if (item['context'] !== undefined && !isObject(item['context'])) {
      problems.push(`${label}: context must be an object`);
    }
    out.push(item as unknown as PackTestCase);
  });
  for (const id of ruleIds) {
    if (!covered.has(id)) problems.push(`tests: rule "${id}" has no test case`);
  }
  return out;
}

/** Hashes a pack's parts the way `digest` and `integrity` do. */
export function packDigest(
  manifest: PackManifest | Record<string, unknown>,
  rules: JsonValue,
  tests: JsonValue,
): string {
  const { integrity: _ignored, ...rest } = manifest as Record<string, unknown>;
  return canonicalHash({ manifest: rest, rules, tests });
}

/** Validates and returns a pack, or throws `PackError` listing every problem. */
export function loadPack(input: PackFiles, options: LoadPackOptions = {}): LoadedPack {
  const problems: string[] = [];
  const rawManifest = parse(input.manifest, 'pack.json', problems);
  if (!isObject(rawManifest)) {
    throw new PackError(undefined, [...problems, 'manifest: must be a JSON object']);
  }
  checkManifest(rawManifest, problems);
  const packId = typeof rawManifest['id'] === 'string' ? rawManifest['id'] : undefined;
  if (problems.length > 0) throw new PackError(packId, problems);
  const manifest = rawManifest as unknown as PackManifest;

  const engineRange = manifest.requires?.engine;
  const engineVersion = options.engineVersion ?? ENGINE_VERSION;
  if (engineRange !== undefined && !satisfiesRange(engineVersion, engineRange)) {
    problems.push(`requires engine ${engineRange}, but this is ${engineVersion}`);
  }
  if (options.version !== undefined && manifest.version !== options.version) {
    problems.push(`pinned to version ${options.version}, but the pack is ${manifest.version}`);
  }

  const contents: Record<string, JsonValue | undefined> = {};
  for (const name of [manifest.files.rules, manifest.files.tests]) {
    const file = Object.prototype.hasOwnProperty.call(input.files, name)
      ? input.files[name]
      : undefined;
    if (file === undefined) {
      problems.push(`file ${name} is missing`);
      continue;
    }
    const value = parse(file, name, problems);
    contents[name] = value;
    const expected = Object.prototype.hasOwnProperty.call(manifest.integrity, name)
      ? manifest.integrity[name]
      : undefined;
    if (expected === undefined) problems.push(`integrity: no hash for ${name}`);
    else if (value !== undefined && canonicalHash(value) !== expected) {
      problems.push(
        `integrity: ${name} does not match its hash; the file was changed after sealing`,
      );
    }
  }
  for (const name of Object.keys(manifest.integrity)) {
    if (name !== manifest.files.rules && name !== manifest.files.tests) {
      problems.push(`integrity: hash for unknown file ${name}`);
    }
  }
  const rulesRaw = contents[manifest.files.rules];
  const testsRaw = contents[manifest.files.tests];
  const rules = checkRules(rulesRaw, manifest, options, problems);
  const tests = checkTests(testsRaw, rules, problems);
  const digest = packDigest(manifest, rulesRaw ?? null, testsRaw ?? null);
  if (options.digest !== undefined && digest !== options.digest) {
    problems.push(`pinned to digest ${options.digest}, but the pack hashes to ${digest}`);
  }
  if (problems.length > 0) throw new PackError(manifest.id, problems);
  return { manifest, rules, tests, digest };
}

/** Computes the `integrity` map for a pack's files (used when sealing a pack). */
export function sealPack(
  manifest: PackManifest,
  files: Readonly<Record<string, string | JsonValue>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of [manifest.files.rules, manifest.files.tests].sort()) {
    const file = files[name];
    if (file === undefined) throw new PackError(manifest.id, [`file ${name} is missing`]);
    out[name] = canonicalHash(typeof file === 'string' ? parseJson(file) : file);
  }
  return out;
}
