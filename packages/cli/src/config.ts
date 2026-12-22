/**
 * The configuration file, `worldcheck.config.json`.
 *
 * Every key is optional; command-line flags override it. Paths inside the
 * file are relative to the file's own folder. Unknown keys are errors, so a
 * typo is reported instead of silently ignored.
 */
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { MAX_RULE_TIMEOUT_MS, parseJson, type JsonObject, type JsonValue } from '@worldcheck/core';

export const CONFIG_FILE_NAME = 'worldcheck.config.json';

/** Largest JSON file the CLI reads whole (config, rules, facts, reports). */
export const MAX_JSON_FILE_BYTES = 256 * 1024 * 1024;

export type ReportFormat = 'text' | 'json' | 'html';
export type FailOn = 'fail' | 'review' | 'never';
export const REPORT_FORMATS: readonly ReportFormat[] = ['text', 'json', 'html'];
export const FAIL_ON: readonly FailOn[] = ['fail', 'review', 'never'];

export interface DatasetConfig {
  /** Dataset name used in rules and reports. Default: the file name without extension. */
  name?: string;
  path: string;
  /** Default: from the extension (`.csv`, `.tsv`, `.json`). */
  format?: 'csv' | 'json';
  /** JSON only: where the array of records is, for example `data.customers`. */
  recordsPath?: string;
  /** CSV only: one-character field separator. */
  delimiter?: string;
  /** CSV only: turn plain numbers and true/false into JSON values. */
  inferTypes?: boolean;
}

export interface PackPin {
  version?: string;
  /** `sha256:` followed by 64 hex digits. */
  digest?: string;
}

export interface WorldCheckConfig {
  datasets?: DatasetConfig[];
  /** `check`: only these domains (quality, privacy, integrity or your own). */
  domains?: string[];
  /** `evaluate`: jurisdiction codes, for example `["EU"]`. */
  jurisdictions?: string[];
  /** Files with declarative rules (a JSON array, or one rule). */
  rules?: string[];
  /** Folders of extra rule packs. */
  packs?: string[];
  /** Run rules whose status is draft. Off by default. */
  includeDraft?: boolean;
  /**
   * Locks rule packs by id: the run is refused if a loaded pack has another
   * version or digest. `worldcheck rules` prints both.
   */
  packPins?: Record<string, PackPin>;
  /** Facts about the organization, inline or as a path to a JSON file. */
  facts?: JsonObject | string;
  industry?: string;
  purpose?: string;
  /** Reference date, YYYY-MM-DD. */
  asOf?: string;
  report?: { format?: ReportFormat; out?: string; title?: string };
  /** JSON Lines file that each run appends a chained audit record to. */
  auditLog?: string;
  /** Which overall result makes the exit code 1. Default `fail`. */
  failOn?: FailOn;
  /** Time limit per rule in milliseconds. Default 60 000; raise it for very large files. */
  ruleTimeoutMs?: number;
  quality?: { missingValueThreshold?: number };
}

/** Raised for problems the user can fix: bad flags, bad config, unreadable files. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export function readJsonFile(path: string, what: string): JsonValue {
  let size: number;
  try {
    size = statSync(path).size;
  } catch {
    throw new UsageError(`Cannot read ${what}: ${path} does not exist`);
  }
  if (size > MAX_JSON_FILE_BYTES) {
    throw new UsageError(`${what} ${path} is larger than ${MAX_JSON_FILE_BYTES} bytes`);
  }
  try {
    return parseJson(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new UsageError(
      `${what} ${path} is not valid JSON: ${error instanceof Error ? error.message : 'parse error'}`,
    );
  }
}

const isObject = (v: JsonValue | undefined): v is JsonObject =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

function stringList(
  v: JsonValue | undefined,
  key: string,
  problems: string[],
): string[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x !== '')) {
    problems.push(`"${key}" must be a list of non-empty strings`);
    return undefined;
  }
  return v as string[];
}

function optString(v: JsonValue | undefined, key: string, problems: string[]): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v === '') {
    problems.push(`"${key}" must be a non-empty string`);
    return undefined;
  }
  return v;
}

function optBool(v: JsonValue | undefined, key: string, problems: string[]): boolean | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'boolean') {
    problems.push(`"${key}" must be true or false`);
    return undefined;
  }
  return v;
}

function oneOf<T extends string>(
  v: JsonValue | undefined,
  key: string,
  allowed: readonly T[],
  problems: string[],
): T | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    problems.push(`"${key}" must be one of ${allowed.join(', ')}`);
    return undefined;
  }
  return v as T;
}

function unknownKeys(
  o: JsonObject,
  allowed: readonly string[],
  where: string,
  problems: string[],
): void {
  for (const key of Object.keys(o).sort()) {
    if (!allowed.includes(key)) problems.push(`unknown key "${key}"${where}`);
  }
}

const TOP_KEYS = [
  '$schema',
  'datasets',
  'domains',
  'jurisdictions',
  'rules',
  'packs',
  'includeDraft',
  'packPins',
  'facts',
  'industry',
  'purpose',
  'asOf',
  'report',
  'auditLog',
  'failOn',
  'ruleTimeoutMs',
  'quality',
] as const;
const DATASET_KEYS = ['name', 'path', 'format', 'recordsPath', 'delimiter', 'inferTypes'] as const;

/**
 * Checks a parsed config and resolves its paths against `baseDir`.
 * Throws a UsageError listing every problem.
 */
export function parseConfig(
  value: JsonValue,
  baseDir: string,
  source = 'config',
): WorldCheckConfig {
  const problems: string[] = [];
  if (!isObject(value)) throw new UsageError(`${source}: must be a JSON object`);
  unknownKeys(value, TOP_KEYS, '', problems);
  const config: WorldCheckConfig = {};
  const path = (p: string): string => resolve(baseDir, p);

  const datasets = value['datasets'];
  if (datasets !== undefined) {
    if (!Array.isArray(datasets)) problems.push('"datasets" must be a list');
    else {
      config.datasets = [];
      datasets.forEach((d, i) => {
        const where = ` in datasets[${i}]`;
        if (!isObject(d)) {
          problems.push(`datasets[${i}] must be an object`);
          return;
        }
        unknownKeys(d, DATASET_KEYS, where, problems);
        const p = optString(d['path'], `datasets[${i}].path`, problems);
        if (p === undefined) {
          if (d['path'] === undefined) problems.push(`datasets[${i}] needs a "path"`);
          return;
        }
        const entry: DatasetConfig = { path: path(p) };
        const name = optString(d['name'], `datasets[${i}].name`, problems);
        if (name !== undefined) entry.name = name;
        const format = oneOf(
          d['format'],
          `datasets[${i}].format`,
          ['csv', 'json'] as const,
          problems,
        );
        if (format !== undefined) entry.format = format;
        const recordsPath = optString(d['recordsPath'], `datasets[${i}].recordsPath`, problems);
        if (recordsPath !== undefined) entry.recordsPath = recordsPath;
        const delimiter = optString(d['delimiter'], `datasets[${i}].delimiter`, problems);
        if (delimiter !== undefined) entry.delimiter = delimiter;
        const inferTypes = optBool(d['inferTypes'], `datasets[${i}].inferTypes`, problems);
        if (inferTypes !== undefined) entry.inferTypes = inferTypes;
        config.datasets?.push(entry);
      });
    }
  }

  const domains = stringList(value['domains'], 'domains', problems);
  if (domains !== undefined) config.domains = domains;
  const jurisdictions = stringList(value['jurisdictions'], 'jurisdictions', problems);
  if (jurisdictions !== undefined) config.jurisdictions = jurisdictions;
  const rules = stringList(value['rules'], 'rules', problems);
  if (rules !== undefined) config.rules = rules.map(path);
  const packs = stringList(value['packs'], 'packs', problems);
  if (packs !== undefined) config.packs = packs.map(path);
  const includeDraft = optBool(value['includeDraft'], 'includeDraft', problems);
  if (includeDraft !== undefined) config.includeDraft = includeDraft;
  const packPins = value['packPins'];
  if (packPins !== undefined) {
    if (!isObject(packPins)) problems.push('"packPins" must be an object of pack id to pin');
    else {
      const pins: Record<string, PackPin> = Object.create(null) as Record<string, PackPin>;
      for (const id of Object.keys(packPins).sort()) {
        const pin = packPins[id];
        const where = `packPins.${id}`;
        if (!isObject(pin)) {
          problems.push(`"${where}" must be an object with version and/or digest`);
          continue;
        }
        unknownKeys(pin, ['version', 'digest'], ` in ${where}`, problems);
        const out: PackPin = {};
        const version = optString(pin['version'], `${where}.version`, problems);
        if (version !== undefined) out.version = version;
        const digest = optString(pin['digest'], `${where}.digest`, problems);
        if (digest !== undefined) {
          if (/^sha256:[0-9a-f]{64}$/.test(digest)) out.digest = digest;
          else
            problems.push(`"${where}.digest" must be sha256: followed by 64 lowercase hex digits`);
        }
        if (out.version === undefined && out.digest === undefined) {
          problems.push(`"${where}" must set version, digest or both`);
        }
        pins[id] = out;
      }
      config.packPins = pins;
    }
  }

  const facts = value['facts'];
  if (facts !== undefined) {
    if (typeof facts === 'string' && facts !== '') config.facts = path(facts);
    else if (isObject(facts)) config.facts = facts;
    else problems.push('"facts" must be an object or a path to a JSON file');
  }
  for (const key of ['industry', 'purpose', 'asOf'] as const) {
    const v = optString(value[key], key, problems);
    if (v !== undefined) config[key] = v;
  }

  const report = value['report'];
  if (report !== undefined) {
    if (!isObject(report)) problems.push('"report" must be an object');
    else {
      unknownKeys(report, ['format', 'out', 'title'], ' in report', problems);
      config.report = {};
      const format = oneOf(report['format'], 'report.format', REPORT_FORMATS, problems);
      if (format !== undefined) config.report.format = format;
      const out = optString(report['out'], 'report.out', problems);
      if (out !== undefined) config.report.out = path(out);
      const title = optString(report['title'], 'report.title', problems);
      if (title !== undefined) config.report.title = title;
    }
  }
  const auditLog = optString(value['auditLog'], 'auditLog', problems);
  if (auditLog !== undefined) config.auditLog = path(auditLog);
  const failOn = oneOf(value['failOn'], 'failOn', FAIL_ON, problems);
  if (failOn !== undefined) config.failOn = failOn;
  const timeout = value['ruleTimeoutMs'];
  if (timeout !== undefined) {
    if (
      typeof timeout !== 'number' ||
      !Number.isInteger(timeout) ||
      timeout < 1 ||
      timeout > MAX_RULE_TIMEOUT_MS
    ) {
      problems.push(`"ruleTimeoutMs" must be a whole number from 1 to ${MAX_RULE_TIMEOUT_MS}`);
    } else config.ruleTimeoutMs = timeout;
  }

  const quality = value['quality'];
  if (quality !== undefined) {
    if (!isObject(quality)) problems.push('"quality" must be an object');
    else {
      unknownKeys(quality, ['missingValueThreshold'], ' in quality', problems);
      const t = quality['missingValueThreshold'];
      if (t !== undefined) {
        if (typeof t !== 'number' || t < 0 || t > 1) {
          problems.push('"quality.missingValueThreshold" must be a number from 0 to 1');
        } else config.quality = { missingValueThreshold: t };
      }
    }
  }

  if (problems.length > 0) {
    throw new UsageError(
      `${source} has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`,
    );
  }
  return config;
}

/** Reads a config file, or the default one in `cwd` if it exists. */
export function loadConfig(
  cwd: string,
  explicit?: string,
): { config: WorldCheckConfig; path?: string } {
  const path = explicit === undefined ? resolve(cwd, CONFIG_FILE_NAME) : resolve(cwd, explicit);
  let exists = true;
  try {
    statSync(path);
  } catch {
    exists = false;
  }
  if (!exists) {
    if (explicit !== undefined) throw new UsageError(`Config file ${path} does not exist`);
    return { config: {} };
  }
  return { config: parseConfig(readJsonFile(path, 'Config file'), dirname(path), path), path };
}

export const STARTER_CONFIG = `{
  "datasets": [{ "name": "customers", "path": "customers.csv" }],
  "domains": ["quality", "privacy", "integrity"],
  "jurisdictions": ["EU"],
  "includeDraft": false,
  "facts": {},
  "report": { "format": "html", "out": "worldcheck-report.html" },
  "failOn": "fail"
}
`;
