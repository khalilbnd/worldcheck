/**
 * Check-digit algorithms for common identifiers. Each function takes the
 * value as written (spaces and hyphens are ignored) and returns whether the
 * check digit is correct. Malformed input returns false.
 */

export const CHECKSUM_ALGORITHMS = ['luhn', 'iban', 'gtin', 'isbn10', 'isbn13', 'isbn'] as const;
export type ChecksumAlgorithm = (typeof CHECKSUM_ALGORITHMS)[number];

export function isChecksumAlgorithm(name: unknown): name is ChecksumAlgorithm {
  return typeof name === 'string' && (CHECKSUM_ALGORITHMS as readonly string[]).includes(name);
}

const compact = (value: string): string => value.replace(/[\s-]/g, '');

/** Luhn (mod 10), as used by payment card numbers. Needs 2 to 19 digits. */
export function luhnValid(value: string): boolean {
  const digits = compact(value);
  if (!/^\d{2,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** IBAN length per country (ISO 13616 registry). */
// prettier-ignore
const IBAN_LENGTHS: Readonly<Record<string, number>> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29, BY: 28,
  CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DJ: 27, DK: 18, DO: 28, DZ: 26, EE: 20, EG: 29, ES: 24,
  FI: 18, FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28,
  IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20,
  LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20, MR: 27, MT: 31, MU: 30, NI: 28,
  NL: 18, NO: 15, OM: 23, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, RU: 33, SA: 24,
  SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26,
  UA: 29, VA: 22, VG: 24, XK: 20, YE: 30,
};

/** IBAN: country length and the ISO 7064 mod 97-10 check. */
export function ibanValid(value: string): boolean {
  const iban = compact(value).toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(iban)) return false;
  const expected = IBAN_LENGTHS[iban.slice(0, 2)];
  if (expected !== undefined && iban.length !== expected) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const part = code >= 65 ? String(code - 55) : ch;
    for (const digit of part) remainder = (remainder * 10 + (digit.charCodeAt(0) - 48)) % 97;
  }
  return remainder === 1;
}

/** GTIN-8, -12 (UPC-A), -13 (EAN-13) or -14: mod 10 with weights 3 and 1. */
export function gtinValid(value: string): boolean {
  const digits = compact(value);
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length - 1; i++) {
    const d = digits.charCodeAt(digits.length - 2 - i) - 48;
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10 === digits.charCodeAt(digits.length - 1) - 48;
}

/** ISBN-10: mod 11 with weights 10 to 1; the last character may be X. */
export function isbn10Valid(value: string): boolean {
  const s = compact(value).toUpperCase();
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const d = s[i] === 'X' ? 10 : s.charCodeAt(i) - 48;
    sum += d * (10 - i);
  }
  return sum % 11 === 0;
}

/** ISBN-13: an EAN-13 starting with 978 or 979. */
export function isbn13Valid(value: string): boolean {
  const s = compact(value);
  return /^97[89]\d{10}$/.test(s) && gtinValid(s);
}

/** Runs the named algorithm. `isbn` accepts either ISBN-10 or ISBN-13. */
export function checksumValid(algorithm: ChecksumAlgorithm, value: string): boolean {
  switch (algorithm) {
    case 'luhn':
      return luhnValid(value);
    case 'iban':
      return ibanValid(value);
    case 'gtin':
      return gtinValid(value);
    case 'isbn10':
      return isbn10Valid(value);
    case 'isbn13':
      return isbn13Valid(value);
    case 'isbn':
      return isbn10Valid(value) || isbn13Valid(value);
  }
}
