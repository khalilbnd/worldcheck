/**
 * Safe handling of regular expressions that come from rules.
 *
 * Patterns are screened before they are compiled. The screen rejects the
 * constructs behind catastrophic backtracking: nested repetition (a
 * repeated group that itself contains a repetition), repeated groups with
 * alternation, back-references and look-arounds. Values tested against a
 * pattern are length-limited. This is a conservative linter, not a proof:
 * together with the length limit and per-rule timeouts it bounds the cost
 * of any single test.
 */
import { WorldCheckError } from './errors.js';

/** Longest pattern accepted. */
export const MAX_PATTERN_LENGTH = 500;
/** Longest value a pattern is tested against. Longer values are not tested. */
export const MAX_REGEX_INPUT_LENGTH = 10_000;
const MAX_BOUND = 1_000;
const ALLOWED_FLAGS = /^[ims]*$/;

/** A pattern was rejected as invalid or unsafe. */
export class UnsafeRegexError extends WorldCheckError {
  readonly pattern: string;

  constructor(pattern: string, reason: string) {
    super('unsafe_regex', `Rejected regular expression /${truncate(pattern)}/: ${reason}`);
    this.name = 'UnsafeRegexError';
    this.pattern = pattern;
  }
}

function truncate(p: string): string {
  return p.length > 60 ? `${p.slice(0, 59)}…` : p;
}

interface Frame {
  /** Contains a variable-length quantifier (`*`, `+`, `?`, `{n,m}`) somewhere inside. */
  repeats: boolean;
  /** Contains `|` directly. */
  alternation: boolean;
}

/**
 * Returns `undefined` if the pattern passes the safety screen, or the reason
 * it was rejected.
 */
export function checkPatternSafety(pattern: string): string | undefined {
  if (typeof pattern !== 'string') return 'pattern must be a string';
  if (pattern.length > MAX_PATTERN_LENGTH) return `longer than ${MAX_PATTERN_LENGTH} characters`;
  const stack: Frame[] = [{ repeats: false, alternation: false }];
  // What the last atom was, so a following quantifier knows what it repeats.
  let lastAtom: { group?: Frame } | undefined;
  let i = 0;
  const top = (): Frame => stack[stack.length - 1] as Frame;

  while (i < pattern.length) {
    const ch = pattern[i] as string;
    if (ch === '\\') {
      const next = pattern[i + 1];
      if (next === undefined) return 'pattern ends with "\\"';
      if (/[1-9]/.test(next) || next === 'k') return 'back-references are not allowed';
      lastAtom = {};
      i += 2;
      continue;
    }
    if (ch === '[') {
      let j = i + 1;
      if (pattern[j] === '^') j++;
      if (pattern[j] === ']') j++;
      while (j < pattern.length && pattern[j] !== ']') j += pattern[j] === '\\' ? 2 : 1;
      if (j >= pattern.length) return 'unterminated character class';
      lastAtom = {};
      i = j + 1;
      continue;
    }
    if (ch === '(') {
      if (pattern.startsWith('(?=', i) || pattern.startsWith('(?!', i)) {
        return 'look-ahead is not allowed';
      }
      if (pattern.startsWith('(?<=', i) || pattern.startsWith('(?<!', i)) {
        return 'look-behind is not allowed';
      }
      stack.push({ repeats: false, alternation: false });
      lastAtom = undefined;
      if (pattern.startsWith('(?:', i)) i += 3;
      else if (pattern.startsWith('(?<', i)) {
        const close = pattern.indexOf('>', i);
        if (close < 0) return 'unterminated group name';
        i = close + 1;
      } else i++;
      continue;
    }
    if (ch === ')') {
      if (stack.length === 1) return 'unbalanced ")"';
      const group = stack.pop() as Frame;
      // The enclosing group contains whatever this group contains.
      if (group.repeats) top().repeats = true;
      if (group.alternation) top().alternation = true;
      lastAtom = { group };
      i++;
      continue;
    }
    if (ch === '|') {
      top().alternation = true;
      lastAtom = undefined;
      i++;
      continue;
    }
    if (ch === '*' || ch === '+' || ch === '?' || ch === '{') {
      // repeating: may match the atom more than once; variable: the count is not fixed.
      let repeating: boolean;
      let variable: boolean;
      let end = i + 1;
      if (ch === '{') {
        const m = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(i));
        if (m === null) {
          // A literal "{" in non-unicode mode; treat as an atom.
          lastAtom = {};
          i++;
          continue;
        }
        const min = Number(m[1]);
        const max = m[2] === undefined ? min : m[3] === '' ? Infinity : Number(m[3]);
        if (min > MAX_BOUND || (max !== Infinity && max > MAX_BOUND)) {
          return `repetition bounds above ${MAX_BOUND} are not allowed`;
        }
        repeating = max > 1;
        variable = max !== min;
        end = i + m[0].length;
      } else {
        repeating = ch !== '?';
        variable = true;
      }
      if (lastAtom === undefined) return 'quantifier without a preceding atom';
      const group = lastAtom.group;
      if (repeating && group !== undefined) {
        if (group.repeats) return 'nested repetition (for example (a+)+) is not allowed';
        if (group.alternation) {
          return 'repetition of a group with alternatives (for example (a|b)*) is not allowed';
        }
      }
      if (variable) top().repeats = true;
      if (pattern[end] === '?') end++; // lazy quantifier
      lastAtom = undefined;
      i = end;
      continue;
    }
    // Any other character, including ^ $ and ".", is an atom.
    lastAtom = ch === '^' || ch === '$' ? undefined : {};
    i++;
  }
  if (stack.length !== 1) return 'unbalanced "("';
  return undefined;
}

/** True if the pattern passes the safety screen and compiles. */
export function isSafePattern(pattern: string, flags = ''): boolean {
  try {
    compileSafeRegex(pattern, flags);
    return true;
  } catch {
    return false;
  }
}

const cache = new Map<string, RegExp>();
const CACHE_LIMIT = 500;

/**
 * Screens and compiles a pattern in Unicode mode. Allowed flags: `i`, `m`, `s`.
 *
 * @throws UnsafeRegexError when the pattern is unsafe or invalid.
 */
export function compileSafeRegex(pattern: string, flags = ''): RegExp {
  const key = `${flags}/${pattern}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  if (!ALLOWED_FLAGS.test(flags))
    throw new UnsafeRegexError(pattern, `flags "${flags}" are not allowed`);
  const reason = checkPatternSafety(pattern);
  if (reason !== undefined) throw new UnsafeRegexError(pattern, reason);
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, `${flags}u`);
  } catch (error) {
    throw new UnsafeRegexError(pattern, error instanceof Error ? error.message : 'invalid pattern');
  }
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, regex);
  return regex;
}

/**
 * Tests a value against a compiled pattern. Returns `undefined` (not
 * tested) when the value is longer than `MAX_REGEX_INPUT_LENGTH`.
 */
export function safeTest(regex: RegExp, value: string): boolean | undefined {
  if (value.length > MAX_REGEX_INPUT_LENGTH) return undefined;
  regex.lastIndex = 0;
  return regex.test(value);
}
