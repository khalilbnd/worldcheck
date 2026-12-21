import type { JsonObject, JsonValue } from './types.js';

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

/** Pattern of a valid fact key. */
export const FACT_KEY_PATTERN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Looks up a dot-separated fact key in a facts object. Only own properties
 * are followed, so prototype keys can never be reached. `null` counts as
 * absent: a fact that is explicitly `null` is unknown, not supplied.
 */
export function lookupFact(facts: JsonObject | undefined, key: string): JsonValue | undefined {
  if (facts === undefined || !FACT_KEY_PATTERN.test(key)) return undefined;
  let current: JsonValue = facts;
  for (const segment of key.split('.')) {
    if (FORBIDDEN_SEGMENTS.has(segment) || !isPlainObject(current)) return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return undefined;
    const next: JsonValue | undefined = current[segment];
    if (next === undefined) return undefined;
    current = next;
  }
  return current === null ? undefined : current;
}

/**
 * Lists the keys of all supplied leaf facts, sorted. Values are not returned,
 * so reports can say which facts were provided without copying them.
 */
export function listFactKeys(facts: JsonObject | undefined, maxDepth = 32): string[] {
  const keys: string[] = [];
  const walk = (obj: JsonObject, prefix: string, depth: number): void => {
    for (const k of Object.keys(obj)) {
      if (FORBIDDEN_SEGMENTS.has(k)) continue;
      const value = obj[k];
      const key = prefix === '' ? k : `${prefix}.${k}`;
      if (isPlainObject(value) && depth < maxDepth && Object.keys(value).length > 0) {
        walk(value, key, depth + 1);
      } else if (value !== null && value !== undefined) {
        keys.push(key);
      }
    }
  };
  if (facts !== undefined) walk(facts, '', 0);
  return keys.sort();
}
