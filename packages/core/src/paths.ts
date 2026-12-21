/**
 * Field paths and selectors.
 *
 * A *path* names one concrete value in a record:
 * `customer.email`, `items[2].price`, `["address.city"]`.
 *
 * A *selector* may also contain `[*]` to match every element of an array:
 * `items[*].price`.
 *
 * Paths are stable: the same value always has the same path, so findings
 * can be compared across runs.
 */
import { WorldCheckError } from './errors.js';
import type { JsonValue } from './types.js';

export type PathSegment =
  { kind: 'key'; key: string } | { kind: 'index'; index: number } | { kind: 'wildcard' };

/** A value reached by a selector. `value` is `undefined` when the field is missing. */
export interface PathMatch {
  path: string;
  value: JsonValue | undefined;
}

/** A leaf value of a record with its concrete path and its array-agnostic pattern. */
export interface FieldLeaf {
  /** Concrete path, for example `items[2].price`. */
  path: string;
  /** Path with array indexes replaced by `[*]`, for example `items[*].price`. */
  pattern: string;
  /** Last key on the path, for example `price`. Empty for array elements at the root. */
  key: string;
  value: JsonValue;
}

const MAX_SELECTOR_LENGTH = 1_000;
const MAX_SEGMENTS = 64;
const PLAIN_KEY = /^[^.[\]"'\s]+$/;

/** An invalid selector. */
export class SelectorError extends WorldCheckError {
  constructor(selector: string, message: string) {
    super('invalid_selector', `Invalid field selector "${selector}": ${message}`);
    this.name = 'SelectorError';
  }
}

/** Parses a selector such as `items[*].price` or `["address.city"]`. */
export function parseSelector(selector: string): PathSegment[] {
  const input: unknown = selector; // untyped callers may pass anything
  if (typeof input !== 'string' || input === '') {
    throw new SelectorError(String(input), 'must be a non-empty string');
  }
  if (selector.length > MAX_SELECTOR_LENGTH) {
    throw new SelectorError(
      selector.slice(0, 40),
      `is longer than ${MAX_SELECTOR_LENGTH} characters`,
    );
  }
  const segments: PathSegment[] = [];
  let i = 0;
  const fail = (message: string): never => {
    throw new SelectorError(selector, `${message} at position ${i}`);
  };
  let expectKey = true;
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === '[') {
      const next = selector[i + 1];
      if (next === '*') {
        if (selector[i + 2] !== ']') fail('expected "]" after "*"');
        segments.push({ kind: 'wildcard' });
        i += 3;
      } else if (next === '"' || next === "'") {
        const quote = next;
        let j = i + 2;
        let key = '';
        while (j < selector.length && selector[j] !== quote) {
          if (selector[j] === '\\') {
            const escaped = selector[j + 1];
            if (escaped === undefined) return fail('unfinished escape');
            key += escaped;
            j += 2;
          } else {
            key += selector.charAt(j);
            j++;
          }
        }
        if (j >= selector.length) fail('unterminated quoted key');
        if (selector[j + 1] !== ']') fail('expected "]" after quoted key');
        segments.push({ kind: 'key', key });
        i = j + 2;
      } else {
        const end = selector.indexOf(']', i);
        const digits = end < 0 ? '' : selector.slice(i + 1, end);
        if (!/^(0|[1-9]\d{0,8})$/.test(digits)) fail('expected an index, "*" or a quoted key');
        segments.push({ kind: 'index', index: Number(digits) });
        i = end + 1;
      }
      expectKey = false;
    } else if (ch === '.') {
      if (expectKey) fail('unexpected "."');
      i++;
      expectKey = true;
      if (i >= selector.length) fail('selector ends with "."');
    } else {
      if (!expectKey) fail('expected "." or "["');
      let j = i;
      while (j < selector.length && selector[j] !== '.' && selector[j] !== '[') j++;
      const key = selector.slice(i, j);
      if (!PLAIN_KEY.test(key)) fail(`invalid key "${key}"; quote it as ["${key}"]`);
      segments.push({ kind: 'key', key });
      i = j;
      expectKey = false;
    }
    if (segments.length > MAX_SEGMENTS) fail(`more than ${MAX_SEGMENTS} segments`);
  }
  return segments;
}

/** Formats one key for use in a path. */
function formatKey(key: string, first: boolean): string {
  if (PLAIN_KEY.test(key)) return first ? key : `.${key}`;
  return `[${JSON.stringify(key)}]`;
}

/** Formats concrete segments as a path string. */
export function formatPath(segments: readonly PathSegment[]): string {
  let out = '';
  for (const s of segments) {
    if (s.kind === 'key') out += formatKey(s.key, out === '');
    else if (s.kind === 'index') out += `[${s.index}]`;
    else out += '[*]';
  }
  return out;
}

function isObject(value: unknown): value is Readonly<Record<string, JsonValue>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ownValue(obj: Readonly<Record<string, JsonValue>>, key: string): JsonValue | undefined {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/**
 * Resolves a selector against a value. Every concrete expansion is returned;
 * a missing field yields one match with `value: undefined`, so callers can
 * tell a missing field from a present one. A wildcard over an empty array,
 * a missing value or a non-array value yields nothing.
 */
export function resolveSelector(root: JsonValue, segments: readonly PathSegment[]): PathMatch[] {
  let current: { path: string; value: JsonValue | undefined }[] = [{ path: '', value: root }];
  for (const seg of segments) {
    const next: { path: string; value: JsonValue | undefined }[] = [];
    for (const { path, value } of current) {
      if (seg.kind === 'key') {
        const child = isObject(value) ? ownValue(value, seg.key) : undefined;
        next.push({ path: path + formatKey(seg.key, path === ''), value: child });
      } else if (seg.kind === 'index') {
        const child = Array.isArray(value) ? value[seg.index] : undefined;
        next.push({ path: `${path}[${seg.index}]`, value: child });
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => {
          next.push({ path: `${path}[${index}]`, value: item });
        });
      }
      // A wildcard over a missing or non-array value matches nothing.
    }
    current = next;
  }
  return current;
}

/** Parses and resolves a selector in one step. */
export function select(root: JsonValue, selector: string): PathMatch[] {
  return resolveSelector(root, parseSelector(selector));
}

/**
 * Lists every leaf value of a record (primitives, empty arrays and empty
 * objects), in key order, with concrete and wildcard paths.
 */
export function listLeaves(root: JsonValue, maxDepth = 64): FieldLeaf[] {
  const out: FieldLeaf[] = [];
  const walk = (
    value: JsonValue,
    path: string,
    pattern: string,
    key: string,
    depth: number,
  ): void => {
    if (Array.isArray(value) && value.length > 0 && depth < maxDepth) {
      value.forEach((item, i) => {
        walk(item, `${path}[${i}]`, `${pattern}[*]`, key, depth + 1);
      });
      return;
    }
    if (isObject(value) && Object.keys(value).length > 0 && depth < maxDepth) {
      for (const k of Object.keys(value)) {
        const child = value[k];
        if (child === undefined) continue;
        walk(
          child,
          path + formatKey(k, path === ''),
          pattern + formatKey(k, pattern === ''),
          k,
          depth + 1,
        );
      }
      return;
    }
    if (path !== '') out.push({ path, pattern, key, value });
  };
  walk(root, '', '', '', 0);
  return out;
}
