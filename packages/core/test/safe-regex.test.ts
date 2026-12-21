import { describe, expect, it } from 'vitest';
import {
  MAX_REGEX_INPUT_LENGTH,
  UnsafeRegexError,
  checkPatternSafety,
  compileSafeRegex,
  isSafePattern,
  safeTest,
} from '../src/index.js';

describe('checkPatternSafety', () => {
  it.each([
    '^[A-Z]{2}\\d{2}[A-Z0-9]{1,30}$',
    '^\\d{5}(-\\d{4})?$',
    '^(\\d{3}-){2}\\d{4}$',
    '^[a-z]+(?:-[a-z]+)?$',
    '^(?<year>\\d{4})-\\d{2}$',
    '^(foo|bar)$',
    'a{2,}b',
    '[)(]x+',
    '[]a]',
    '[^]a]',
    'a{',
    '\\(\\)+',
    'x*?y',
  ])('accepts %s', (pattern) => {
    expect(checkPatternSafety(pattern)).toBeUndefined();
  });

  it.each([
    ['(a+)+$', 'nested repetition'],
    ['((a+))+', 'nested repetition'],
    ['(a*)*', 'nested repetition'],
    ['(\\w+\\s?)+$', 'nested repetition'],
    ['(a{1,3}){2,}', 'nested repetition'],
    ['(a|aa)+', 'alternatives'],
    ['((a|b))*', 'alternatives'],
    ['(a)\\1', 'back-references'],
    ['(?<x>a)\\k<x>', 'back-references'],
    ['a(?=b)', 'look-ahead'],
    ['a(?!b)', 'look-ahead'],
    ['(?<=a)b', 'look-behind'],
    ['(?<!a)b', 'look-behind'],
    ['a{1,5000}', 'bounds above'],
    ['a{2000}', 'bounds above'],
    ['*a', 'without a preceding atom'],
    ['^+', 'without a preceding atom'],
    ['(a', 'unbalanced "("'],
    ['a)', 'unbalanced ")"'],
    ['[abc', 'unterminated character class'],
    ['(?<name', 'unterminated group name'],
    ['abc\\', 'ends with'],
    ['x'.repeat(501), 'longer than'],
  ])('rejects %s', (pattern, reason) => {
    expect(checkPatternSafety(pattern)).toContain(reason);
  });

  it('rejects non-strings', () => {
    expect(checkPatternSafety(1 as never)).toMatch(/string/);
  });
});

describe('compileSafeRegex', () => {
  it('compiles in unicode mode, caches and honors allowed flags', () => {
    const r = compileSafeRegex('^é+$', 'i');
    expect(r.flags).toBe('iu');
    expect(compileSafeRegex('^é+$', 'i')).toBe(r);
    expect(r.test('ÉÉ')).toBe(true);
  });

  it('rejects unsafe patterns, invalid syntax and other flags', () => {
    expect(() => compileSafeRegex('(a+)+')).toThrow(UnsafeRegexError);
    expect(() => compileSafeRegex('a{')).toThrow(UnsafeRegexError); // invalid in unicode mode
    expect(() => compileSafeRegex('a', 'g')).toThrow(/flags/);
    expect(isSafePattern('^a+$')).toBe(true);
    expect(isSafePattern('(a+)+')).toBe(false);
  });

  it('keeps its cache bounded', () => {
    for (let i = 0; i < 510; i++) compileSafeRegex(`^x${i}$`);
    expect(compileSafeRegex('^x509$').test('x509')).toBe(true);
  });
});

describe('safeTest', () => {
  it('refuses to test overlong values', () => {
    const r = compileSafeRegex('^a+$');
    expect(safeTest(r, 'aaa')).toBe(true);
    expect(safeTest(r, 'a'.repeat(MAX_REGEX_INPUT_LENGTH + 1))).toBeUndefined();
  });

  it('finishes quickly on classic attack strings because unsafe patterns never compile', () => {
    const attack = `${'a'.repeat(5_000)}!`;
    const start = Date.now();
    expect(safeTest(compileSafeRegex('^[a-z]+$'), attack)).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
