/**
 * Built-in value formats. Every pattern here is written to run in linear
 * time; user-supplied patterns go through the safe-regex screen instead.
 */
import { COUNTRY_CODES, CURRENCY_CODES } from './codes.js';
import { parseIsoTimestamp } from './expression.js';

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const URL_HTTP = /^https?:\/\/[^\s/?#@:]+(:\d{1,5})?([/?#][^\s]*)?$/i;
const URI = /^[a-zA-Z][a-zA-Z0-9+.-]*:[^\s]+$/;
const E164 = /^\+[1-9]\d{6,14}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX_GROUP = /^[0-9a-fA-F]{1,4}$/;

function isIpv6(value: string): boolean {
  if (value.length > 45 || !value.includes(':')) return false;
  let text = value;
  let groupsNeeded = 8;
  const lastColon = text.lastIndexOf(':');
  const tail = text.slice(lastColon + 1);
  if (tail.includes('.')) {
    if (!IPV4.test(tail)) return false;
    text = `${text.slice(0, lastColon + 1)}0:0`;
    groupsNeeded = 8;
  }
  const halves = text.split('::');
  if (halves.length > 2) return false;
  const parse = (part: string): string[] | undefined => {
    if (part === '') return [];
    const groups = part.split(':');
    return groups.every((g) => HEX_GROUP.test(g)) ? groups : undefined;
  };
  const left = parse(halves[0] ?? '');
  const right = halves.length === 2 ? parse(halves[1] ?? '') : [];
  if (left === undefined || right === undefined) return false;
  const count = left.length + right.length;
  return halves.length === 2 ? count < groupsNeeded : count === groupsNeeded;
}

/** Names of the built-in formats. */
export const FORMAT_NAMES = [
  'email',
  'date',
  'date-time',
  'uri',
  'url',
  'uuid',
  'ipv4',
  'ipv6',
  'phone-e164',
  'country-code',
  'currency-code',
] as const;

export type FormatName = (typeof FORMAT_NAMES)[number];

const VALIDATORS: Record<FormatName, (value: string) => boolean> = {
  email: (v) => v.length <= 254 && EMAIL.test(v),
  date: (v) => DATE.test(v) && parseIsoTimestamp(v) !== null,
  'date-time': (v) => v.includes('T') && parseIsoTimestamp(v) !== null,
  uri: (v) => v.length <= 2048 && URI.test(v),
  url: (v) => v.length <= 2048 && URL_HTTP.test(v),
  uuid: (v) => UUID.test(v),
  ipv4: (v) => IPV4.test(v),
  ipv6: isIpv6,
  'phone-e164': (v) => E164.test(v),
  'country-code': (v) => COUNTRY_CODES.has(v),
  'currency-code': (v) => CURRENCY_CODES.has(v),
};

/** True if `name` is a built-in format. */
export function isFormatName(name: unknown): name is FormatName {
  return typeof name === 'string' && (FORMAT_NAMES as readonly string[]).includes(name);
}

/** Tests a string against a built-in format. */
export function matchesFormat(format: FormatName, value: string): boolean {
  return VALIDATORS[format](value);
}
