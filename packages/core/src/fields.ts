/**
 * Field helpers for heuristic rules: cached leaf listings and
 * field-name heuristics.
 */
import { listLeaves, type FieldLeaf } from './paths.js';
import type { Dataset, JsonValue } from './types.js';

const leafCache = new WeakMap<readonly unknown[], FieldLeaf[][]>();

/** Leaves of every record of a dataset, computed once per dataset. */
export function leavesOf(dataset: Dataset): FieldLeaf[][] {
  let leaves = leafCache.get(dataset.records);
  if (leaves === undefined) {
    leaves = dataset.records.map((r) => listLeaves(r));
    leafCache.set(dataset.records, leaves);
  }
  return leaves;
}

const tokenCache = new Map<string, readonly string[]>();
const TOKEN_CACHE_SIZE = 10_000;

/**
 * Splits a field name into lower-case words: `createdAt` → [created, at].
 * Results are cached, because rules ask for the same few names once per
 * record; the returned array is frozen.
 */
export function nameTokens(key: string): readonly string[] {
  let tokens = tokenCache.get(key);
  if (tokens === undefined) {
    tokens = Object.freeze(
      key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .split(/[^A-Za-z0-9]+/)
        .filter((t) => t !== '')
        .map((t) => t.toLowerCase()),
    );
    // Data with very many distinct keys must not grow the cache without bound.
    if (tokenCache.size >= TOKEN_CACHE_SIZE) tokenCache.clear();
    tokenCache.set(key, tokens);
  }
  return tokens;
}

/** A test on a field name. */
export type NameMatcher = (tokens: readonly string[], key: string) => boolean;

export const anyToken =
  (...words: string[]): NameMatcher =>
  (tokens) =>
    tokens.some((t) => words.includes(t));

/** True for values that carry no information: missing, null or blank text. */
export function isBlank(value: JsonValue | undefined): boolean {
  return (
    value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
  );
}

const fieldCache = new WeakMap<Dataset, readonly string[]>();

/**
 * Top-level field names of a dataset: the CSV header, or keys in first-seen
 * order. Computed once per dataset object; the returned array is a copy.
 */
export function topLevelFields(dataset: Dataset): string[] {
  let fields = fieldCache.get(dataset);
  if (fields === undefined) {
    const seen = new Set<string>(dataset.source?.fields ?? []);
    for (const record of dataset.records) for (const key of Object.keys(record)) seen.add(key);
    fields = [...seen];
    fieldCache.set(dataset, fields);
  }
  return [...fields];
}
