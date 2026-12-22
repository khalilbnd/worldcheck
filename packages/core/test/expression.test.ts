import { describe, expect, it } from 'vitest';
import { type JsonValue } from '../src/index.js';
import { ExpressionError, compileExpression, parseIsoTimestamp } from '../src/extend.js';

const env = { asOf: '2026-12-21' };
const run = (source: string, record: JsonValue = {}): JsonValue =>
  compileExpression(source).evaluate(record, env);

describe('expression language', () => {
  const rec = {
    a: 5,
    b: 7,
    s: 'Hello',
    blank: '  ',
    n: null,
    list: [1, 'x'],
    obj: { k: 1, 'odd key': 2 },
    start: '2024-01-10',
    end: '2024-01-05',
    when: '2024-01-01T10:00:00+01:00',
    status: 'active',
  };

  it.each<[string, JsonValue]>([
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['10 / 4', 2.5],
    ['10 % 4', 2],
    ['-a + 1', -4],
    ['a < b && b > a', true],
    ['a <= 5 && a >= 5', true],
    ['a == 5', true],
    ['a != 5', false],
    ["s == 'Hello'", true],
    ['"ab" < "b"', true],
    ["s + ' world'", 'Hello world'],
    ["status in ['active', 'paused']", true],
    ["status in ['x']", false],
    ['!(a > b)', true],
    ['missing == null', true],
    ['n == null', true],
    ['a == null', false],
    ['len(s)', 5],
    ['len(list)', 2],
    ['len(obj)', 2],
    ['lower(s)', 'hello'],
    ['upper(s)', 'HELLO'],
    ['trim(blank)', ''],
    ['is_null(missing)', true],
    ['is_null(a)', false],
    ['is_empty(blank)', true],
    ['is_empty(list)', false],
    ['is_empty([])', true],
    ['is_empty(n)', true],
    ['is_empty(obj)', false],
    ['is_empty(a)', false],
    ["number(' 12.5 ')", 12.5],
    ['number(a)', 5],
    ["number('x')", null],
    ['date(end) < date(start)', true],
    ['date(when)', Date.parse('2024-01-01T09:00:00Z')],
    ['days(date(start) - date(end))', 5],
    ['as_of() > date(start)', true],
    ['abs(0 - a)', 5],
    ['min(a, b, 3)', 3],
    ['max(a, b)', 7],
    ['coalesce(missing, n, a)', 5],
    ['coalesce(missing)', null],
    ["contains(s, 'ell')", true],
    ["contains(list, 'x')", true],
    ['contains(list, 2)', false],
    ["starts_with(s, 'He')", true],
    ["ends_with(s, 'lo')", true],
    ["matches(s, '^h[a-z]+$', 'i')", true],
    ["matches(s, '^h')", false],
    ['field(\'obj["odd key"]\')', 2],
    ['obj["odd key"] + obj.k', 3],
    ['list[1]', 'x'],
    ['true || missing > 1', true],
    ['false && missing > 1', false],
    ["'a\\'b\\n\\t\\r\\\\\\\"'", 'a\'b\n\t\r\\"'],
    ['1e2', 100],
  ])('%s', (source, expected) => {
    expect(run(source, rec)).toEqual(expected);
  });

  it.each([
    'missing > 1',
    'missing + 1',
    "a < 'x'",
    'a / 0',
    'a % 0',
    '!missing',
    '-s',
    'missing in [1]',
    "a in 'x'",
    'list == list',
    'null in [1, list]',
    'missing > 1 && true',
    'missing > 1 || false',
    'len(a)',
    'lower(a)',
    'upper(a)',
    'trim(a)',
    'date(a)',
    "date('2024-13-01')",
    "date('2023-02-30T00:00:00Z')",
    "date('2024-01-01T10:00')",
    'days(s)',
    'abs(s)',
    'min(a, s)',
    'contains(a, 1)',
    'contains([list], 1)',
    'starts_with(a, s)',
    'ends_with(a, s)',
    'matches(a, "x")',
  ])('%s is null (cannot tell)', (source) => {
    expect(run(source, rec)).toBeNull();
  });

  it('reports which fields it reads', () => {
    expect(compileExpression('b.c > a && a == field(\'["x y"]\')').fields).toEqual([
      '["x y"]',
      'a',
      'b.c',
    ]);
  });

  it.each([
    ['', 'non-empty'],
    ['1 +', 'unexpected end of expression'],
    ['(1', 'expected ")"'],
    ['1 2', 'unexpected a number'],
    ['a ?', 'unexpected character "?"'],
    ['"abc', 'unterminated string'],
    ["'\\x'", 'unsupported escape'],
    ['nope(1)', 'unknown function "nope"'],
    ['len(1, 2)', 'takes 1 argument'],
    ['min()', 'takes 1 to 16'],
    ['field(a)', 'literal string'],
    ['field("a[*]")', 'wildcards'],
    ['field("a..b")', 'Invalid field selector'],
    ['matches(a, b)', 'literal pattern'],
    ["matches(a, 'x', b)", 'literal flags'],
    ["matches(a, '(a+)+')", 'nested repetition'],
    ['a.', 'expected a field name'],
    ['a[b]', 'expected an index'],
    ['in', 'unexpected "in"'],
    [')', 'unexpected ")"'],
    ['9e999', 'out of range'],
    ['1+'.repeat(600) + '1', 'more than 1000 tokens'],
    ['('.repeat(60) + '1' + ')'.repeat(60), 'nested deeper'],
    ['x'.repeat(2001), 'longer than 2000'],
  ])('rejects %j', (source, message) => {
    expect(() => compileExpression(source)).toThrow(ExpressionError);
    expect(() => compileExpression(source)).toThrow(message);
  });

  it('cannot reach anything outside the record', () => {
    expect(run('constructor', {})).toBeNull();
    expect(run('toString', {})).toBeNull();
    expect(() => compileExpression('globalThis.process')).not.toThrow();
    expect(run('globalThis.process', {})).toBeNull();
  });
});

describe('parseIsoTimestamp', () => {
  it('accepts dates and zoned date-times only', () => {
    expect(parseIsoTimestamp('2024-02-29')).toBe(Date.UTC(2024, 1, 29));
    expect(parseIsoTimestamp('2023-02-29')).toBeNull();
    expect(parseIsoTimestamp('2024-01-01T00:00:00.5Z')).toBe(Date.UTC(2024, 0, 1, 0, 0, 0, 500));
    expect(parseIsoTimestamp('2024-01-01T00:00')).toBeNull();
    expect(parseIsoTimestamp('01/02/2024')).toBeNull();
  });
});
