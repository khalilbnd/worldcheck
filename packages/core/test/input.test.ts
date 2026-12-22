import { describe, expect, it } from 'vitest';
import { describeParseError } from '../src/input-json.js';
import {
  InputError,
  csvDataset,
  jsonDataset,
  jsonType,
  maskString,
  maskValue,
  parseJson,
} from '../src/index.js';
import { parseCsvRows, toJsonValue, type CsvRow } from '../src/extend.js';

async function rows(
  source: Parameters<typeof parseCsvRows>[0],
  delimiter?: string,
): Promise<CsvRow[]> {
  const out: CsvRow[] = [];
  for await (const row of parseCsvRows(source, delimiter === undefined ? {} : { delimiter }))
    out.push(row);
  return out;
}

function* chunked(text: string, size: number): Generator<string> {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

describe('mask', () => {
  it('hides values but keeps their shape', () => {
    expect(maskValue('jane.doe@example.com')).toBe('j***m');
    expect(maskValue('abcd')).toBe('****');
    expect(maskValue('')).toBe('(empty)');
    expect(maskString('👩‍💻xyz👍')).toMatch(/^👩\*\*\*👍$/u);
    expect(maskValue(42)).toBe('<number>');
    expect(maskValue(true)).toBe('true');
    expect(maskValue(null)).toBe('null');
    expect(maskValue(undefined)).toBe('(missing)');
    expect(maskValue([1, 2])).toBe('<array of 2>');
    expect(maskValue({ a: 1 })).toBe('<object>');
    expect([
      jsonType(undefined),
      jsonType(null),
      jsonType([]),
      jsonType({}),
      jsonType('x'),
    ]).toEqual(['missing', 'null', 'array', 'object', 'string']);
  });
});

describe('parseJson', () => {
  it('parses into null-prototype objects', () => {
    const value = parseJson('\uFEFF{"a":{"b":[1,{"c":"\\"}"}]}}') as Record<string, unknown>;
    expect(Object.getPrototypeOf(value)).toBeNull();
    expect(Object.getPrototypeOf(value['a'])).toBeNull();
    expect(value).toEqual({ a: { b: [1, { c: '"}' }] } });
  });

  it('rejects prototype keys, deep nesting, oversize and invalid input', () => {
    expect(() => parseJson('{"__proto__":{"admin":true}}')).toThrow(/Forbidden key "__proto__"/);
    expect(() => parseJson('[{"constructor":{}}]')).toThrow(/Forbidden key "constructor"/);
    expect(({} as Record<string, unknown>)['admin']).toBeUndefined();
    expect(() => parseJson('['.repeat(65) + ']'.repeat(65))).toThrow(/deeper than 64/);
    expect(() => parseJson('[[1]]', { maxDepth: 1 })).toThrow(/deeper than 1/);
    expect(parseJson('["[[[[", 1]', { maxDepth: 1 })).toEqual(['[[[[', 1]);
    expect(() => parseJson('[1,2]', { maxChars: 3 })).toThrow(/larger than 3/);
    expect(() => parseJson('{bad')).toThrow(/Invalid JSON/);
    // The parser's message quotes input text; ours keeps only the position.
    for (const bad of ['{"email": bob@example.com}', '{"name": "Alice Martin', '["ok",']) {
      let message = '';
      try {
        parseJson(bad);
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toMatch(/^Invalid JSON: /);
      expect(message).not.toMatch(/bob|example|Alice|Martin/);
    }
    expect(describeParseError(new SyntaxError('Unexpected end of JSON input'))).toBe(
      'input ends too early',
    );
    expect(
      describeParseError(
        new SyntaxError(
          'Bad control character in string literal in JSON at position 7 (line 1 column 8)',
        ),
      ),
    ).toBe('control character in a string at line 1, column 8');
    expect(describeParseError(new SyntaxError('Unterminated string in JSON at position 12'))).toBe(
      'unterminated string at position 12',
    );
    expect(describeParseError(new SyntaxError('Bad escaped character in JSON at position 3'))).toBe(
      'bad escape in a string at position 3',
    );
    expect(describeParseError('x')).toBe('unexpected character');
    expect(() => parseJson(5 as never)).toThrow(/must be text/);
  });
});

describe('toJsonValue', () => {
  it('copies plain data into frozen null-prototype objects', () => {
    const v = toJsonValue({ a: [1, { b: 'x', skip: undefined }], c: null }) as Record<
      string,
      unknown
    >;
    expect(v).toEqual({ a: [1, { b: 'x' }], c: null });
    expect(Object.isFrozen(v)).toBe(true);
    expect(Object.getPrototypeOf(v)).toBeNull();
  });

  it('rejects values that are not JSON data', () => {
    expect(() => toJsonValue({ d: new Date() })).toThrow(/not plain JSON data/);
    expect(() => toJsonValue({ n: Number.NaN })).toThrow(/Non-finite/);
    expect(() => toJsonValue({ f: () => 1 })).toThrow(/not JSON data \(function\)/);
    expect(() => toJsonValue(JSON.parse('{"__proto__":1}'))).toThrow(/Forbidden key/);
    expect(() => toJsonValue({ a: { b: 1 } }, { maxDepth: 1 })).toThrow(/deeper than 1/);
  });
});

describe('jsonDataset', () => {
  it('builds datasets from arrays, single objects and nested paths', () => {
    expect(jsonDataset('a', '[{"x":1},{"x":2}]').records).toHaveLength(2);
    expect(jsonDataset('b', { x: 1 }).records).toEqual([{ x: 1 }]);
    const nested = jsonDataset('c', '{"data":{"customers":[{"id":1}]}}', {
      recordsPath: 'data.customers',
    });
    expect(nested.records).toEqual([{ id: 1 }]);
    expect(nested.source).toEqual({ format: 'json' });
    expect(Object.isFrozen(nested.records[0])).toBe(true);
  });

  it('rejects bad shapes and too many records', () => {
    expect(() => jsonDataset('a', '[1]')).toThrow(/Record 0 is not an object/);
    expect(() => jsonDataset('a', '{"x":[]}', { recordsPath: 'y' })).toThrow(/exactly one/);
    expect(() => jsonDataset('a', '[{},{}]', { limits: { maxRecords: 1 } })).toThrow(
      /more than 1 records/,
    );
  });
});

describe('parseCsvRows', () => {
  it('handles quotes, escaped quotes, embedded newlines and line endings', async () => {
    const text = 'a,b,c\r\n1,"x, y","say ""hi"""\n2,"multi\r\nline",\r3,,"" \n';
    expect(await rows(text)).toEqual([
      { fields: ['a', 'b', 'c'], line: 1 },
      { fields: ['1', 'x, y', 'say "hi"'], line: 2 },
      { fields: ['2', 'multi\r\nline', ''], line: 3 },
      { fields: ['3', '', ' '], line: 5 },
    ]);
  });

  it('gives the same rows however the text is chunked', async () => {
    const text = '\uFEFFid;name\r\n1;"Ana\r\nMaria"\r\n2;"B""o"\r\n\r\n3;C';
    const whole = await rows(text, ';');
    for (const size of [1, 2, 3, 7]) expect(await rows(chunked(text, size), ';')).toEqual(whole);
    expect(whole.map((r) => r.line)).toEqual([1, 2, 4, 6]);
    expect(whole[0]?.fields).toEqual(['id', 'name']);
  });

  it('decodes UTF-8 bytes split across chunks', async () => {
    const bytes = new TextEncoder().encode('name\nJosé\nZoë');
    const pieces = [bytes.slice(0, 7), bytes.slice(7, 9), bytes.slice(9)];
    async function* asyncChunks(): AsyncGenerator<Uint8Array> {
      for (const p of pieces) yield p;
    }
    expect((await rows(asyncChunks())).map((r) => r.fields[0])).toEqual(['name', 'José', 'Zoë']);
    await expect(rows([new Uint8Array([0xff, 0xfe])])).rejects.toThrow(/not valid UTF-8/);
  });

  it('reports tolerated problems', async () => {
    const issues: string[] = [];
    const out: CsvRow[] = [];
    for await (const row of parseCsvRows('a,b\n"x"y,1\nq"z,2\n"open', {}, (i) =>
      issues.push(i.code),
    ))
      out.push(row);
    expect(out.map((r) => r.fields)).toEqual([['a', 'b'], ['xy', '1'], ['q"z', '2'], ['open']]);
    expect(issues).toEqual(['text_after_quote', 'quote_in_unquoted_field', 'unterminated_quote']);
  });

  it('enforces limits and options', async () => {
    await expect(rows('a,b', '"')).rejects.toThrow(/delimiter/);
    await expect(rows('a,b', ';;')).rejects.toThrow(/delimiter/);
    const gen = parseCsvRows('x'.repeat(20), { maxFieldLength: 10 });
    await expect(gen.next()).rejects.toThrow(/longer than 10/);
    const cols = parseCsvRows('a,b,c', { maxColumns: 2 });
    await expect(cols.next()).rejects.toThrow(/more than 2 columns/);
  });
});

describe('csvDataset', () => {
  it('reads records keyed by header, as text by default', async () => {
    const ds = await csvDataset('customers', 'id,name,age\n1,Ana,30\n2,Ben,\n');
    expect(ds.records).toEqual([
      { id: '1', name: 'Ana', age: '30' },
      { id: '2', name: 'Ben', age: '' },
    ]);
    expect(Object.getPrototypeOf(ds.records[0])).toBeNull();
    expect(Object.isFrozen(ds.records[0])).toBe(true);
    expect(ds.source).toEqual({ format: 'csv', fields: ['id', 'name', 'age'], issues: [] });
  });

  it('infers numbers and booleans only when asked, conservatively', async () => {
    const ds = await csvDataset(
      'd',
      'a,b,c,d,e,f\n42,-1.5e3,007,true,FALSE,12345678901234567890\n',
      {
        inferTypes: true,
      },
    );
    expect(ds.records[0]).toEqual({
      a: 42,
      b: -1500,
      c: '007',
      d: true,
      e: 'FALSE',
      f: '12345678901234567890',
    });
  });

  it('records header problems and ragged rows', async () => {
    const ds = await csvDataset('d', 'id, name ,,id\n1,a,b,c\n2,a\n3,a,b,c,d\n');
    expect(ds.source?.fields).toEqual(['id', 'name', 'column_3', 'id_2']);
    expect(ds.source?.issues?.map((i) => [i.code, i.line, i.record])).toEqual([
      ['header_whitespace', 1, undefined],
      ['empty_header', 1, undefined],
      ['duplicate_header', 1, undefined],
      ['ragged_row', 3, 1],
      ['ragged_row', 4, 2],
    ]);
    expect(ds.records[1]).toEqual({ id: '2', name: 'a' });
    expect(ds.records[2]).toEqual({ id: '3', name: 'a', column_3: 'b', id_2: 'c' });
  });

  it('caps recorded issues and enforces the record limit', async () => {
    const ragged = `a,b\n${'1\n'.repeat(5)}`;
    const ds = await csvDataset('d', ragged, { maxIssues: 2 });
    expect(ds.source?.issues?.map((i) => i.code)).toEqual([
      'ragged_row',
      'ragged_row',
      'issues_truncated',
    ]);
    await expect(csvDataset('d', 'a\n1\n2\n', { maxRecords: 1 })).rejects.toThrow(InputError);
    await expect(csvDataset('d', '__proto__,x\n1,2\n')).rejects.toThrow(/Forbidden column/);
  });

  it('handles empty input', async () => {
    const ds = await csvDataset('d', '');
    expect(ds.records).toEqual([]);
    expect(ds.source?.fields).toEqual([]);
  });
});
