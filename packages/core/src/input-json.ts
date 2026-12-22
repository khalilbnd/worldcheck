/**
 * JSON input: parsing with limits, prototype-safe objects and conversion
 * into datasets.
 */
import { WorldCheckError } from './errors.js';
import { select } from './paths.js';
import type { DataRecord, Dataset, JsonObject, JsonValue } from './types.js';

/** Limits applied to untrusted input. */
export interface InputLimits {
  /** Maximum input size in characters. Default 256 MiB worth of characters. */
  maxChars?: number;
  /** Maximum nesting depth of arrays and objects. Default 64. */
  maxDepth?: number;
  /** Maximum number of records in a dataset. Default 5 000 000. */
  maxRecords?: number;
}

export const DEFAULT_LIMITS: Required<InputLimits> = {
  maxChars: 256 * 1024 * 1024,
  maxDepth: 64,
  maxRecords: 5_000_000,
};

/** Keys rejected anywhere in input, because they can pollute prototypes. */
export const FORBIDDEN_INPUT_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor']);

/** Input could not be read. */
export class InputError extends WorldCheckError {
  readonly line: number | undefined;

  constructor(message: string, line?: number) {
    super('invalid_input', line === undefined ? message : `${message} (line ${line})`);
    this.name = 'InputError';
    this.line = line;
  }
}

function limitsOf(limits: InputLimits | undefined): Required<InputLimits> {
  return { ...DEFAULT_LIMITS, ...limits };
}

/** Scans JSON text for its maximum nesting depth without parsing it. */
function checkDepth(text: string, maxDepth: number): void {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 0x5c)
        i++; // backslash: skip the escaped character
      else if (c === 0x22) inString = false;
    } else if (c === 0x22) inString = true;
    else if (c === 0x7b || c === 0x5b) {
      if (++depth > maxDepth) throw new InputError(`JSON is nested deeper than ${maxDepth} levels`);
    } else if (c === 0x7d || c === 0x5d) depth--;
  }
}

/**
 * Parses JSON text into null-prototype objects. Rejects `__proto__` and
 * `constructor` keys, input above `maxChars` and nesting above `maxDepth`.
 */
export function parseJson(text: string, limits?: InputLimits): JsonValue {
  const { maxChars, maxDepth } = limitsOf(limits);
  if (typeof text !== 'string') throw new InputError('JSON input must be text');
  if (text.length > maxChars)
    throw new InputError(`JSON input is larger than ${maxChars} characters`);
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  checkDepth(body, maxDepth);
  try {
    return JSON.parse(body, (_key, value: unknown) => toSafeObject(value)) as JsonValue;
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError(`Invalid JSON: ${describeParseError(error)}`);
  }
}

/**
 * Turns a JSON.parse error into a message without input text. V8 quotes a
 * slice of the input ("...{"email": bob@exam"...), which may be personal
 * data and would end up in logs, so only the kind of error and its position
 * are kept.
 */
export function describeParseError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  let kind = 'unexpected character';
  if (/unexpected end/i.test(message)) kind = 'input ends too early';
  else if (/unterminated string/i.test(message)) kind = 'unterminated string';
  else if (/bad control character/i.test(message)) kind = 'control character in a string';
  else if (/bad escaped character/i.test(message)) kind = 'bad escape in a string';
  const position = /\bposition (\d+)/.exec(message);
  const line = /\(line (\d+) column (\d+)\)/.exec(message);
  if (line !== null) return `${kind} at line ${line[1]}, column ${line[2]}`;
  if (position !== null) return `${kind} at position ${position[1]}`;
  return kind;
}

function toSafeObject(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const out = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_INPUT_KEYS.has(key)) throw new InputError(`Forbidden key "${key}" in input`);
    out[key] = (value as Record<string, unknown>)[key];
  }
  return out;
}

/**
 * Copies a JavaScript value into safe, frozen JSON data: null-prototype
 * objects, no forbidden keys, finite numbers only, depth-limited.
 */
export function toJsonValue(value: unknown, limits?: InputLimits): JsonValue {
  const { maxDepth } = limitsOf(limits);
  const visit = (v: unknown, path: string, depth: number): JsonValue => {
    if (depth > maxDepth)
      throw new InputError(`Value is nested deeper than ${maxDepth} levels at ${path}`);
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new InputError(`Non-finite number at ${path}`);
      return v;
    }
    if (Array.isArray(v)) {
      return Object.freeze(
        v.map((item, i) => visit(item, `${path}[${i}]`, depth + 1)),
      ) as JsonValue[];
    }
    if (typeof v === 'object') {
      const proto = Object.getPrototypeOf(v) as unknown;
      if (proto !== Object.prototype && proto !== null) {
        throw new InputError(`Value at ${path} is not plain JSON data`);
      }
      const out = Object.create(null) as JsonObject;
      for (const key of Object.keys(v)) {
        if (FORBIDDEN_INPUT_KEYS.has(key))
          throw new InputError(`Forbidden key "${key}" at ${path}`);
        const child = (v as Record<string, unknown>)[key];
        if (child === undefined) continue;
        out[key] = visit(child, `${path}.${key}`, depth + 1);
      }
      return Object.freeze(out);
    }
    throw new InputError(`Value at ${path} is not JSON data (${typeof v})`);
  };
  return visit(value, '$', 0);
}

function deepFreeze(value: JsonValue): JsonValue {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** Options for `jsonDataset`. */
export interface JsonDatasetOptions {
  /** Selector of the array of records inside the document, for example `data.customers`. */
  recordsPath?: string;
  limits?: InputLimits;
}

/**
 * Builds a dataset from JSON text or an already-parsed value. The records
 * are an array of objects (or a single object), optionally found at
 * `recordsPath`.
 */
export function jsonDataset(
  name: string,
  source: unknown,
  options: JsonDatasetOptions = {},
): Dataset {
  const limits = limitsOf(options.limits);
  const root = typeof source === 'string' ? parseJson(source, limits) : toJsonValue(source, limits);
  let container: JsonValue = root;
  if (options.recordsPath !== undefined) {
    const matches = select(root, options.recordsPath).filter((m) => m.value !== undefined);
    if (matches.length !== 1) {
      throw new InputError(`recordsPath "${options.recordsPath}" must match exactly one value`);
    }
    container = (matches[0] as { value: JsonValue }).value;
  }
  const items: JsonValue[] = Array.isArray(container) ? container : [container];
  if (items.length > limits.maxRecords) {
    throw new InputError(`Dataset has more than ${limits.maxRecords} records`);
  }
  const records: DataRecord[] = items.map((item, i) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new InputError(`Record ${i} is not an object`);
    }
    return deepFreeze(item) as DataRecord;
  });
  return Object.freeze({
    name,
    records: Object.freeze(records),
    source: Object.freeze({ format: 'json' }),
  });
}
