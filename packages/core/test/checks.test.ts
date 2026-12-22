import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  formatReport,
  matchesFormat,
  type Dataset,
  type DeclarativeCheck,
  type Finding,
} from '../src/index.js';
import { BUILTIN_CHECKS, DATA_CHECKS, Tally } from '../src/extend.js';
import { clock, declarativeRule } from './helpers.js';

const customers: Dataset = {
  name: 'customers',
  records: [
    {
      id: 'c1',
      email: 'ana@example.com',
      age: 34,
      status: 'active',
      joined: '2024-01-10',
      left: '2024-06-01',
      tags: ['a'],
    },
    {
      id: 'c2',
      email: 'not-an-email',
      age: '41',
      status: 'ACTIVE',
      joined: '2025-03-02',
      left: '2025-01-01',
    },
    { id: 'c1', email: '', age: 17, status: 'gone', joined: '2030-01-01' },
    {
      id: 'c4',
      email: null,
      age: 'old',
      status: 'paused',
      joined: '03/04/2024',
      items: [{ sku: 'x' }, {}],
    },
  ],
};
const orders: Dataset = { name: 'orders', records: [{ id: 'o1', total: 10 }] };

async function check(check: DeclarativeCheck, datasets: Dataset[] = [customers]): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.register(declarativeRule('t.rule', check));
  const report = await new Engine({ registry, clock }).evaluate({ datasets });
  return report.findings[0] as Finding;
}

const notes = (f: Finding): (string | number | undefined)[][] =>
  f.evidence.map((e) => [e.record, e.path, e.note]);

describe('required', () => {
  it('flags missing, null and blank values', async () => {
    const f = await check({ type: 'required', fields: ['email', 'left'] });
    expect(f.outcome).toBe('fail');
    expect(f.message).toBe('4 of 8 values fail: "email", "left" must have a value.');
    expect(notes(f)).toEqual([
      [2, 'email', 'empty'],
      [2, 'left', 'missing'],
      [3, 'email', 'null'],
      [3, 'left', 'missing'],
    ]);
  });

  it('allows empty text when asked, and handles wildcards', async () => {
    expect((await check({ type: 'required', field: 'id', allowEmpty: true })).outcome).toBe('pass');
    const items = await check({ type: 'required', field: 'items[*].sku', dataset: 'customers' });
    expect(notes(items)).toEqual([[3, 'items[1].sku', 'missing']]);
  });
});

describe('type', () => {
  it('checks JSON types, including integer', async () => {
    const f = await check({ type: 'type', field: 'age', types: ['integer'] });
    expect(f.outcome).toBe('fail');
    expect(f.evidence.map((e) => [e.record, e.maskedValue, e.note])).toEqual([
      [1, '****', 'expected integer, found string'],
      [3, '****', 'expected integer, found string'],
    ]);
    expect((await check({ type: 'type', field: 'age', types: ['number', 'string'] })).outcome).toBe(
      'pass',
    );
    expect((await check({ type: 'type', field: 'email', types: 'string' })).outcome).toBe('fail');
    expect((await check({ type: 'type', field: 'tags', types: ['array'] })).outcome).toBe('pass');
  });

  it('is unknown when the field never appears', async () => {
    const f = await check({ type: 'type', field: 'nothing', types: 'string' });
    expect(f.outcome).toBe('unknown');
    expect(f.message).toMatch(/No values were found/);
  });
});

describe('format', () => {
  it('checks built-in formats and skips missing values', async () => {
    const f = await check({ type: 'format', field: 'email', format: 'email' });
    expect(f.outcome).toBe('fail');
    expect(f.evidence.map((e) => [e.record, e.maskedValue, e.note])).toEqual([
      [1, 'n***l', 'does not match format "email"'],
      [2, '(empty)', 'does not match format "email"'],
    ]);
    const dates = await check({ type: 'format', field: 'joined', format: 'date' });
    expect(notes(dates)).toEqual([[3, 'joined', 'does not match format "date"']]);
    const types = await check({ type: 'format', field: 'age', format: 'email' });
    expect(types.evidence[0]?.note).toBe('expected text, found number');
  });

  it('checks safe custom patterns, and treats overlong values as undecided', async () => {
    const f = await check({ type: 'format', field: 'id', pattern: '^c\\d$' });
    expect(f.outcome).toBe('pass');
    const long: Dataset = { name: 'd', records: [{ v: 'a'.repeat(10_001) }] };
    const u = await check({ type: 'format', field: 'v', pattern: '^a+$' }, [long]);
    expect(u.outcome).toBe('unknown');
    expect(u.evidence[0]?.note).toBe('value too long to test');
    const ci = await check({ type: 'format', field: 'status', pattern: '^active$', flags: 'i' });
    expect(ci.evidence.map((e) => e.record)).toEqual([2, 3]);
  });

  it.each<[string, string, boolean]>([
    ['email', 'a.b+c@sub.example.co', true],
    ['email', 'a@b', false],
    ['date-time', '2024-01-01T10:00:00Z', true],
    ['date-time', '2024-01-01', false],
    ['uri', 'mailto:a@b.c', true],
    ['uri', 'no scheme', false],
    ['url', 'https://example.com:8080/path?q=1#x', true],
    ['url', 'ftp://example.com', false],
    ['uuid', '123e4567-e89b-12d3-a456-426614174000', true],
    ['uuid', '123e4567', false],
    ['ipv4', '192.168.0.1', true],
    ['ipv4', '256.1.1.1', false],
    ['ipv6', '2001:db8::1', true],
    ['ipv6', '::ffff:192.168.0.1', true],
    ['ipv6', '1:2:3:4:5:6:7:8', true],
    ['ipv6', '1:2:3:4:5:6:7', false],
    ['ipv6', '1::2::3', false],
    ['ipv6', 'g::1', false],
    ['ipv6', '::ffff:999.1.1.1', false],
    ['ipv6', 'abc', false],
    ['phone-e164', '+213555123456', true],
    ['phone-e164', '0555123456', false],
    ['country-code', 'DZ', true],
    ['country-code', 'dz', false],
    ['currency-code', 'EUR', true],
    ['currency-code', 'EURO', false],
  ])('format %s accepts %j: %s', (format, value, ok) => {
    expect(matchesFormat(format as never, value)).toBe(ok);
  });
});

describe('range', () => {
  it('checks numbers and numeric text', async () => {
    const f = await check({ type: 'range', field: 'age', min: 18, max: 40 });
    expect(f.evidence.map((e) => [e.record, e.note])).toEqual([
      [1, 'above maximum'],
      [2, 'below minimum'],
      [3, 'not a number'],
    ]);
    const ex = await check({
      type: 'range',
      field: 'age',
      exclusiveMin: 17,
      exclusiveMax: 41,
      dataset: 'customers',
    });
    expect(ex.evidence.map((e) => [e.record, e.note])).toEqual([
      [1, 'not below exclusive maximum'],
      [2, 'not above exclusive minimum'],
      [3, 'not a number'],
    ]);
  });

  it('checks dates against fixed dates and the run date', async () => {
    const f = await check({ type: 'range', field: 'joined', min: '2024-01-01', max: '$asOf' });
    expect(f.evidence.map((e) => [e.record, e.note])).toEqual([
      [2, 'above maximum'],
      [3, 'not a date'],
    ]);
  });

  it('checks lengths', async () => {
    const f = await check({ type: 'range', field: 'id', minLength: 2, maxLength: 2 });
    expect(f.outcome).toBe('pass');
    const t = await check({ type: 'range', field: 'tags', minLength: 2 });
    expect(t.evidence[0]?.note).toBe('too short');
    const a = await check({ type: 'range', field: 'age', maxLength: 1 });
    expect(a.evidence.map((e) => e.note)).toEqual([
      'has no length',
      'too long',
      'has no length',
      'too long',
    ]);
  });
});

describe('enum', () => {
  it('checks allowed values, optionally ignoring case', async () => {
    const f = await check({ type: 'enum', field: 'status', values: ['active', 'paused'] });
    expect(f.evidence.map((e) => e.record)).toEqual([1, 2]);
    expect(f.message).toContain('one of "active", "paused"');
    const ci = await check({
      type: 'enum',
      field: 'status',
      values: ['active', 'paused'],
      ignoreCase: true,
    });
    expect(ci.evidence.map((e) => e.record)).toEqual([2]);
    const nums = await check({
      type: 'enum',
      field: 'tags',
      values: Array.from({ length: 12 }, (_, i) => i),
    });
    expect(nums.message).toContain('… (12 values)');
    expect(nums.evidence[0]?.note).toBe('not an allowed value');
  });
});

describe('unique', () => {
  it('finds duplicates, with composite keys and case folding', async () => {
    const f = await check({ type: 'unique', field: 'id' });
    expect(f.outcome).toBe('fail');
    expect(f.message).toBe('1 of 4 records fail: "id" must be unique.');
    expect(f.evidence).toEqual([
      {
        id: 't.rule#1',
        dataset: 'customers',
        record: 2,
        path: 'id',
        note: 'same "id" as record 0',
        category: 'integrity.duplicate-key',
        related: [{ dataset: 'customers', record: 0 }],
      },
    ]);
    const composite = await check({ type: 'unique', fields: ['id', 'status'] });
    expect(composite.outcome).toBe('pass');
    const ci = await check({ type: 'unique', field: 'status', ignoreCase: true });
    expect(ci.evidence.map((e) => e.record)).toEqual([1]);
    const skipNull = await check({ type: 'unique', field: 'left' });
    expect(skipNull.outcome).toBe('pass');
  });
});

describe('expression', () => {
  it('passes, fails or leaves records undecided', async () => {
    const f = await check({ type: 'expression', expression: 'date(left) >= date(joined)' });
    expect(f.outcome).toBe('fail');
    expect(f.evidence.map((e) => [e.record, e.note])).toEqual([
      [1, 'condition is false (fields: joined, left)'],
    ]);
    const when = await check({
      type: 'expression',
      expression: 'date(left) >= date(joined)',
      when: 'left != null && status == "active"',
    });
    expect(when.outcome).toBe('pass');
    expect(when.message).toContain('All 1 records pass');
    const undecided = await check({
      type: 'expression',
      expression: 'number(age) >= 18',
      when: 'age != 17',
    });
    expect(undecided.outcome).toBe('unknown');
    expect(undecided.evidence[0]?.note).toContain('cannot be decided');
    const nonBool = await check({ type: 'expression', expression: 'age' });
    expect(nonBool.evidence[0]?.note).toBe('expression did not give true or false');
    const literal = await check({ type: 'expression', expression: '1 > 2' });
    expect(literal.evidence[0]?.note).toBe('condition is false');
    const lit2 = await check({ type: 'expression', expression: 'null > 2' });
    expect(lit2.evidence[0]?.note).toBe('cannot be decided');
  });
});

describe('record-count', () => {
  it('checks dataset sizes', async () => {
    expect((await check({ type: 'record-count', min: 1 }, [customers, orders])).outcome).toBe(
      'pass',
    );
    const f = await check({ type: 'record-count', min: 2, max: 3 }, [customers, orders]);
    expect(f.evidence.map((e) => [e.dataset, e.note])).toEqual([
      ['customers', 'has 4 records'],
      ['orders', 'has 1 records'],
    ]);
    expect(f.message).toContain('at least 2 and at most 3');
    expect((await check({ type: 'record-count', max: 9 }, [orders])).outcome).toBe('pass');
  });
});

describe('missing data', () => {
  it('is unknown when the named dataset or any data is missing', async () => {
    const named = await check({ type: 'required', field: 'id', dataset: 'suppliers' });
    expect(named).toMatchObject({
      outcome: 'unknown',
      message: 'Dataset "suppliers" was not supplied.',
    });
    for (const type of Object.keys(DATA_CHECKS)) {
      const params: Record<string, DeclarativeCheck> = {
        required: { type, field: 'id' },
        type: { type, field: 'id', types: 'string' },
        format: { type, field: 'id', format: 'email' },
        range: { type, field: 'id', min: 1 },
        enum: { type, field: 'id', values: ['a'] },
        unique: { type, field: 'id' },
        expression: { type, expression: 'id != null' },
        'record-count': { type, min: 1 },
        reference: { type, field: 'id', target: { dataset: 'customers', field: 'id' } },
        checksum: { type, field: 'id', algorithm: 'luhn' },
      };
      const f = await check(params[type] as DeclarativeCheck, []);
      expect([type, f.outcome, f.message]).toEqual([type, 'unknown', 'No data was supplied.']);
      const g = await check({ ...(params[type] as DeclarativeCheck), dataset: 'nope' }, []);
      expect(g.outcome).toBe('unknown');
    }
  });
});

describe('parameter validation', () => {
  it.each<[DeclarativeCheck, string]>([
    [{ type: 'required' }, 'exactly one of "field" or "fields"'],
    [{ type: 'required', field: 'a', fields: ['b'] }, 'exactly one of "field" or "fields"'],
    [{ type: 'required', fields: [] }, 'non-empty array'],
    [{ type: 'required', fields: [1] }, 'must be strings'],
    [{ type: 'required', fields: ['a..b'] }, 'Invalid field selector'],
    [{ type: 'required', field: 'a', allowEmpty: 'yes' }, 'must be true or false'],
    [{ type: 'required', field: 'a', dataset: '' }, '"dataset" must be a non-empty string'],
    [{ type: 'required', field: 'a', extra: 1 }, 'unknown parameter "extra"'],
    [{ type: 'type', field: 'a' }, '"types" must be one of'],
    [{ type: 'type', field: 'a', types: ['date'] }, 'unknown type "date"'],
    [{ type: 'type', types: 'string' }, '"field" is required'],
    [{ type: 'type', field: '', types: 'string' }, '"field" must be a non-empty string'],
    [{ type: 'type', field: 'a[', types: 'string' }, 'Invalid field selector'],
    [{ type: 'format', field: 'a' }, 'exactly one of "format" or "pattern"'],
    [{ type: 'format', field: 'a', format: 'zip' }, 'unknown format "zip"'],
    [{ type: 'format', field: 'a', pattern: '(a+)+' }, 'nested repetition'],
    [{ type: 'format', field: 'a', pattern: 'x', flags: 'g' }, 'flags'],
    [{ type: 'range', field: 'a' }, 'give at least one of'],
    [{ type: 'range', field: 'a', min: 'soon' }, '"min" must be a number, an ISO date or "$asOf"'],
    [{ type: 'range', field: 'a', min: 1, max: '2024-01-01' }, 'all be numbers or all be dates'],
    [{ type: 'range', field: 'a', minLength: -1 }, '"minLength" must be a whole number'],
    [{ type: 'enum', field: 'a', values: [] }, '"values" must be a list'],
    [{ type: 'enum', field: 'a', values: [{}] }, 'only text, numbers and booleans'],
    [{ type: 'unique', field: 'a[*]' }, 'wildcards are not allowed'],
    [{ type: 'expression' }, '"expression" is required'],
    [{ type: 'expression', expression: 'a >' }, 'Invalid expression'],
    [{ type: 'expression', expression: 'a', when: '(' }, 'Invalid expression'],
    [{ type: 'record-count' }, 'give "min", "max" or both'],
    [{ type: 'record-count', min: 1.5 }, '"min" must be a whole number'],
  ])('rejects %j', async (params, problem) => {
    const f = await check(params);
    expect(f.outcome).toBe('not_assessed');
    expect(f.reason?.code).toBe('invalid_check');
    expect(f.message).toContain(problem);
    const handler = BUILTIN_CHECKS[params.type as keyof typeof BUILTIN_CHECKS];
    expect(handler.validate(params).join(' ')).toContain(problem);
  });

  it('accepts valid parameters', () => {
    expect(BUILTIN_CHECKS.required.validate({ type: 'required', field: 'a' })).toEqual([]);
  });

  it('marks invalid checks for review', async () => {
    const registry = new RuleRegistry();
    registry.register(declarativeRule('bad', { type: 'range', field: 'a' }));
    const report = await new Engine({ registry, clock }).evaluate({ datasets: [customers] });
    expect(report.status).toBe('review_required');
  });

  it('can turn off built-in checks', async () => {
    const registry = new RuleRegistry();
    registry.register(declarativeRule('r', { type: 'required', field: 'id' }));
    const engine = new Engine({ registry, clock, builtinChecks: false });
    expect(engine.checkTypes()).toEqual([]);
    expect((await engine.evaluate({ datasets: [customers] })).findings[0]?.reason?.code).toBe(
      'unsupported_check',
    );
  });
});

describe('reports from declarative checks', () => {
  it('never contain the raw values that failed', async () => {
    const registry = new RuleRegistry();
    registry.registerAll([
      declarativeRule('a', { type: 'format', field: 'email', format: 'email' }),
      declarativeRule('b', { type: 'enum', field: 'status', values: ['active'] }),
      declarativeRule('c', { type: 'range', field: 'age', max: 20 }),
      declarativeRule('d', { type: 'unique', field: 'email' }),
    ]);
    const report = await new Engine({ registry, clock }).evaluate({ datasets: [customers] });
    const text = JSON.stringify(report) + formatReport(report);
    for (const raw of ['not-an-email', 'ACTIVE', 'gone', '"41"']) expect(text).not.toContain(raw);
  });
});

describe('Tally time checks', () => {
  it('asks the rule clock every 4096 values', () => {
    let calls = 0;
    const tally = new Tally({
      checkTime: () => {
        calls++;
      },
    });
    for (let i = 0; i < 8192; i++) tally.pass();
    tally.fail({ dataset: 'd', record: 0 });
    tally.unsure({ dataset: 'd', record: 1 });
    expect(calls).toBe(2);
    expect(new Tally().result('x').outcome).toBe('unknown');
  });
});
