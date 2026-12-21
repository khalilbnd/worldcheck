/**
 * Masking and pseudonymization of personal data.
 *
 * - `maskFor` gives a category-aware partial mask for reports and previews:
 *   enough to recognise a value's shape, not enough to recover it.
 * - `pseudonymize` gives a keyed token (HMAC-SHA-256). The same value and key
 *   always give the same token, so joins still work, but the value cannot be
 *   recovered without the key. Unkeyed hashes are not offered: emails and
 *   phone numbers can be recovered from them by guessing.
 * - `maskDataset` applies one of these to every detected field and to
 *   personal data found inside free text.
 */
import {
  canonicalJson,
  hmacSha256Hex,
  maskValue,
  resolveSelector,
  parseSelector,
  type Dataset,
  type JsonObject,
  type JsonValue,
} from '@worldcheck/core';
import type { DetectionResult } from './detect.js';

const digitsOf = (text: string): string => text.replace(/\D/g, '');

/** A category-aware partial mask, safe to show in reports. */
export function maskFor(category: string, value: JsonValue | undefined): string {
  if (typeof value !== 'string' && typeof value !== 'number') return maskValue(value);
  const text = String(value).trim();
  switch (category) {
    case 'email': {
      const at = text.lastIndexOf('@');
      if (at <= 0) return maskValue(text);
      const dot = text.lastIndexOf('.');
      const tld = dot > at ? text.slice(dot) : '';
      return `${text.charAt(0)}***@***${tld}`;
    }
    case 'phone': {
      const digits = digitsOf(text);
      return digits.length < 6 ? '****' : `***${digits.slice(-2)}`;
    }
    case 'payment-card': {
      const digits = digitsOf(text);
      return digits.length < 12 ? '****' : `****${digits.slice(-4)}`;
    }
    case 'bank-account': {
      const compact = text.replace(/\s/g, '');
      return compact.length < 12
        ? '****'
        : `${compact.slice(0, 2).toUpperCase()}***${compact.slice(-4)}`;
    }
    case 'date-of-birth':
      return '****-**-**';
    case 'national-id':
    case 'person-name':
    case 'postal-address':
    case 'geolocation':
      return '****';
    default:
      return category.startsWith('special.') ? '****' : maskValue(value);
  }
}

/** Minimum key length for pseudonymization, in characters. */
export const MIN_PSEUDONYM_KEY_LENGTH = 16;

/**
 * Keyed pseudonym: `tok_` and the first 16 hex digits of
 * HMAC-SHA-256(key, canonical JSON of the value). Keep the key secret and
 * separate from the data.
 */
export function pseudonymize(value: JsonValue, key: string): string {
  if (typeof key !== 'string' || key.length < MIN_PSEUDONYM_KEY_LENGTH) {
    throw new RangeError(
      `The pseudonymization key must be at least ${MIN_PSEUDONYM_KEY_LENGTH} characters`,
    );
  }
  return `tok_${hmacSha256Hex(key, canonicalJson(value)).slice(0, 16)}`;
}

export type MaskStrategy = 'mask' | 'redact' | 'pseudonymize';

export interface MaskDatasetOptions {
  /** `mask` (default): partial masks; `redact`: `[REDACTED]`; `pseudonymize`: keyed tokens. */
  strategy?: MaskStrategy;
  /** Required for `pseudonymize`. */
  key?: string;
}

const REDACTED = '[REDACTED]';

function replacement(category: string, value: JsonValue, options: MaskDatasetOptions): string {
  switch (options.strategy ?? 'mask') {
    case 'redact':
      return REDACTED;
    case 'pseudonymize':
      return pseudonymize(value, options.key as string);
    case 'mask':
      return maskFor(category, value);
  }
}

/** Deep, writable, null-prototype copy of a JSON value. */
function copy(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(copy);
  if (value !== null && typeof value === 'object') {
    const out = Object.create(null) as JsonObject;
    for (const [k, v] of Object.entries(value)) out[k] = copy(v);
    return out;
  }
  return value;
}

/** Replaces the value at a concrete path in a writable copy. */
function setAt(root: JsonValue, path: string, update: (v: JsonValue) => JsonValue): void {
  const segments = parseSelector(path);
  let node: JsonValue = root;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const last = i === segments.length - 1;
    if (seg === undefined || seg.kind === 'wildcard') return;
    if (seg.kind === 'index') {
      if (!Array.isArray(node) || seg.index >= node.length) return;
      if (last) node[seg.index] = update(node[seg.index] as JsonValue);
      else node = node[seg.index] as JsonValue;
    } else {
      if (node === null || typeof node !== 'object' || Array.isArray(node)) return;
      if (!Object.prototype.hasOwnProperty.call(node, seg.key)) return;
      if (last) node[seg.key] = update(node[seg.key] as JsonValue);
      else node = node[seg.key] as JsonValue;
    }
  }
}

/**
 * Returns a copy of the dataset with detected personal data masked,
 * redacted or pseudonymized. Fields are handled by their most confident
 * category; personal data inside free text is replaced in place.
 */
export function maskDataset(
  dataset: Dataset,
  detection: DetectionResult,
  options: MaskDatasetOptions = {},
): Dataset {
  if ((options.strategy ?? 'mask') === 'pseudonymize') {
    // Validates the key before touching any record.
    pseudonymize('', options.key as string);
  }
  const fields = detection.fields.filter((f) => f.dataset === dataset.name);
  const embedded = detection.embedded.filter((e) => e.dataset === dataset.name);
  const records = dataset.records.map((r) => copy(r) as JsonObject);
  for (const field of fields) {
    const category = field.categories[0]?.category;
    if (category === undefined) continue;
    const segments = parseSelector(field.path);
    records.forEach((record) => {
      for (const m of resolveSelector(record, segments)) {
        if (m.value === undefined || m.value === null) continue;
        setAt(record, m.path, (v) => replacement(category, v, options));
      }
    });
  }
  for (const e of embedded) {
    const record = records[e.record];
    if (record === undefined) continue;
    setAt(record, e.path, (v) =>
      typeof v === 'string' ? v.split(e.text).join(replacement(e.category, e.text, options)) : v,
    );
  }
  const out: Dataset = { name: dataset.name, records };
  if (dataset.source !== undefined) out.source = dataset.source;
  return out;
}
