import { describe, expect, it } from 'vitest';
import {
  SelectorError,
  formatPath,
  parseSelector,
  resolveSelector,
  select,
  type JsonValue,
} from '../src/index.js';
import { listLeaves } from '../src/extend.js';

describe('parseSelector', () => {
  it('parses keys, indexes, wildcards and quoted keys', () => {
    expect(parseSelector("a.b[2][*][\"x.y\"]['q\\'s']")).toEqual([
      { kind: 'key', key: 'a' },
      { kind: 'key', key: 'b' },
      { kind: 'index', index: 2 },
      { kind: 'wildcard' },
      { kind: 'key', key: 'x.y' },
      { kind: 'key', key: "q's" },
    ]);
    expect(parseSelector('["first name"].x')).toEqual([
      { kind: 'key', key: 'first name' },
      { kind: 'key', key: 'x' },
    ]);
  });

  it.each([
    ['', 'non-empty'],
    ['.a', 'unexpected "."'],
    ['a.', 'ends with'],
    ['a..b', 'unexpected "."'],
    ['a[', 'expected an index'],
    ['a[01]', 'expected an index'],
    ['a[*', 'expected "]"'],
    ['a["x', 'unterminated'],
    ['a["x"', 'expected "]"'],
    ['a["\\', 'unfinished escape'],
    ['a[0]b', 'expected "." or "["'],
    ['first name', 'quote it'],
    ['x'.repeat(1001), 'longer than'],
    [Array.from({ length: 70 }, () => 'a').join('.'), 'more than 64'],
  ])('rejects %j', (selector, message) => {
    expect(() => parseSelector(selector)).toThrow(SelectorError);
    expect(() => parseSelector(selector)).toThrow(message);
  });

  it('rejects non-strings', () => {
    expect(() => parseSelector(5 as never)).toThrow(/non-empty/);
  });
});

describe('formatPath', () => {
  it('round-trips through parseSelector', () => {
    for (const s of ['a.b[0]', 'items[*].price', '["a.b"].c', 'x["with space"][3]']) {
      expect(formatPath(parseSelector(s))).toBe(s);
    }
  });
});

describe('resolveSelector', () => {
  const record: JsonValue = {
    name: 'x',
    tags: ['a', 'b'],
    items: [{ price: 1 }, { price: 2 }, {}],
    nested: { 'a.b': 5 },
    empty: [],
  };

  it('resolves concrete and wildcard selectors with stable paths', () => {
    expect(select(record, 'name')).toEqual([{ path: 'name', value: 'x' }]);
    expect(select(record, 'items[*].price')).toEqual([
      { path: 'items[0].price', value: 1 },
      { path: 'items[1].price', value: 2 },
      { path: 'items[2].price', value: undefined },
    ]);
    expect(select(record, 'nested["a.b"]')).toEqual([{ path: 'nested["a.b"]', value: 5 }]);
    expect(select(record, 'tags[1]')).toEqual([{ path: 'tags[1]', value: 'b' }]);
  });

  it('reports missing fields as undefined and empty wildcards as nothing', () => {
    expect(select(record, 'missing.deeper')).toEqual([
      { path: 'missing.deeper', value: undefined },
    ]);
    expect(select(record, 'tags[9]')).toEqual([{ path: 'tags[9]', value: undefined }]);
    expect(select(record, 'name[0]')).toEqual([{ path: 'name[0]', value: undefined }]);
    expect(select(record, 'name[*]')).toEqual([]);
    expect(select(record, 'missing[*].x')).toEqual([]);
    expect(select(record, 'empty[*]')).toEqual([]);
  });

  it('never reads inherited properties', () => {
    expect(resolveSelector(record, [{ kind: 'key', key: 'toString' }])[0]?.value).toBeUndefined();
    expect(select({}, 'constructor')[0]?.value).toBeUndefined();
  });
});

describe('listLeaves', () => {
  it('lists leaves with concrete paths, patterns and keys', () => {
    const leaves = listLeaves({ a: 1, b: { c: [true, { d: null }] }, e: [], f: {}, 'g h': 'x' });
    expect(leaves).toEqual([
      { path: 'a', pattern: 'a', key: 'a', value: 1 },
      { path: 'b.c[0]', pattern: 'b.c[*]', key: 'c', value: true },
      { path: 'b.c[1].d', pattern: 'b.c[*].d', key: 'd', value: null },
      { path: 'e', pattern: 'e', key: 'e', value: [] },
      { path: 'f', pattern: 'f', key: 'f', value: {} },
      { path: '["g h"]', pattern: '["g h"]', key: 'g h', value: 'x' },
    ]);
  });

  it('stops at the depth limit and skips undefined', () => {
    expect(listLeaves({ a: { b: { c: 1 } } }, 1)).toEqual([
      { path: 'a', pattern: 'a', key: 'a', value: { b: { c: 1 } } },
    ]);
    expect(listLeaves({ a: undefined } as never)).toEqual([]);
    expect(listLeaves(5)).toEqual([]);
  });
});
