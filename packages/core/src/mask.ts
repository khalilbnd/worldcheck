/**
 * Masking for evidence. A masked value shows the shape of a value without
 * revealing it, so findings never carry raw data by default.
 */
import type { JsonValue } from './types.js';

/** Masks any JSON value for display in a finding. */
export function maskValue(value: JsonValue | undefined): string {
  if (value === undefined) return '(missing)';
  if (value === null) return 'null';
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') return '<number>';
  if (Array.isArray(value)) return `<array of ${value.length}>`;
  if (typeof value === 'object') return '<object>';
  return maskString(value);
}

/**
 * Masks a string: the first and last characters stay, the middle becomes
 * `***`. Strings of four characters or fewer are fully masked. Length is
 * not revealed beyond that.
 */
export function maskString(value: string): string {
  const chars = Array.from(value); // code points, not UTF-16 units
  if (chars.length === 0) return '(empty)';
  if (chars.length <= 4) return '****';
  return `${chars[0] ?? ''}***${chars[chars.length - 1] ?? ''}`;
}

/** JSON type name of a value: `string`, `number`, `integer` is not distinguished here. */
export function jsonType(
  value: JsonValue | undefined,
): 'missing' | 'null' | 'string' | 'number' | 'boolean' | 'array' | 'object' {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value as 'string' | 'number' | 'boolean' | 'object';
}
