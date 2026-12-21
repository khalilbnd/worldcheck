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

/** Splits a field name into lower-case words: `createdAt` → [created, at]. */
export function nameTokens(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter((t) => t !== '')
    .map((t) => t.toLowerCase());
}

/** A test on a field name. */
export type NameMatcher = (tokens: string[], key: string) => boolean;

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

/** Top-level field names of a dataset: the CSV header, or keys in first-seen order. */
export function topLevelFields(dataset: Dataset): string[] {
  const seen = new Set<string>(dataset.source?.fields ?? []);
  for (const record of dataset.records) for (const key of Object.keys(record)) seen.add(key);
  return [...seen];
}
