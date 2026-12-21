import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  jsonDataset,
  type DeclarativeCheck,
  type Finding,
} from '@worldcheck/core';
import { jsonSchemaCheck, screenSchema } from '../src/index.js';

const clock = (): Date => new Date('2026-12-21T09:00:00.000Z');

const schema = {
  type: 'object',
  required: ['id', 'email'],
  properties: {
    id: { type: 'string', pattern: '^C\\d{3}$' },
    email: { type: 'string', format: 'email' },
    age: { type: 'integer', minimum: 0 },
    tags: { type: 'array', items: { type: 'string' } },
    'odd/key~': { type: 'number' },
  },
  additionalProperties: false,
};

const records = [
  { id: 'C001', email: 'a@b.co', age: 3, tags: ['x'] },
  { id: 'X1', email: 'secret-value', age: -1, tags: ['ok', 7], 'odd/key~': 'nope' },
  { id: 'C003' },
  { id: 'C004', email: 'c@d.ef', extra: true },
];

async function check(params: Omit<DeclarativeCheck, 'type'>, data = records): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.register({
    id: 'schema.rule',
    version: '1.0.0',
    domain: 'quality',
    title: 'Schema',
    severity: 'medium',
    status: 'approved',
    check: { type: 'json-schema', ...params } as DeclarativeCheck,
  });
  const engine = new Engine({ registry, clock, checkHandlers: { 'json-schema': jsonSchemaCheck } });
  const report = await engine.evaluate({ datasets: [jsonDataset('customers', data)] });
  return report.findings[0] as Finding;
}

describe('json-schema check', () => {
  it('reports each failing value with its path and keyword, never the raw value', async () => {
    const f = await check({ schema });
    expect(f.outcome).toBe('fail');
    expect(f.message).toBe('3 of 4 records fail: records must match the JSON Schema.');
    const rows = f.evidence.map((e) => [e.record, e.path, e.maskedValue, e.note]);
    expect(rows).toEqual(
      expect.arrayContaining([
        [1, 'id', '****', 'fails "pattern" (#/properties/id/pattern)'],
        [1, 'email', 's***e', 'fails "format" (#/properties/email/format)'],
        [1, 'age', '<number>', 'fails "minimum" (#/properties/age/minimum)'],
        [1, 'tags[1]', '<number>', 'fails "type" (#/properties/tags/items/type)'],
        [1, 'odd/key~', '****', 'fails "type" (#/properties/odd~1key~0/type)'],
        [2, undefined, undefined, 'fails "required" (#/required)'],
      ]),
    );
    expect(JSON.stringify(f)).not.toContain('secret-value');
    expect(f.evidence.some((e) => e.record === 3 && e.note?.includes('additionalProperties'))).toBe(
      true,
    );
  });

  it('passes valid records and supports other drafts', async () => {
    expect((await check({ schema, draft: '7' }, [records[0] as never])).outcome).toBe('pass');
    expect((await check({ schema: true })).outcome).toBe('pass');
    expect((await check({ schema: false }, [{ a: 1 } as never])).outcome).toBe('fail');
  });

  it('is unknown without data', async () => {
    const f = await check({ schema, dataset: 'nope' });
    expect(f.outcome, f.message).toBe('unknown');
  });

  it.each<[Omit<DeclarativeCheck, 'type'>, string]>([
    [{}, '"schema" must be a JSON Schema object'],
    [{ schema: [] }, '"schema" must be a JSON Schema object'],
    [{ schema, draft: '6' }, '"draft" must be one of'],
    [{ schema: { pattern: '(a+)+$' } }, 'unsafe pattern at #/pattern: nested repetition'],
    [{ schema: { patternProperties: { '(x|y)*': {} } } }, 'unsafe pattern at #/patternProperties'],
    [{ schema: { $ref: 'https://example.com/schema.json' } }, 'only local references'],
    [{ schema, other: 1 }, 'unknown parameter "other"'],
  ])('rejects invalid parameters %j', async (params, problem) => {
    const f = await check(params);
    expect(f.outcome).toBe('not_assessed');
    expect(f.reason?.code).toBe('invalid_check');
    expect(f.message).toContain(problem);
  });

  it('screens nested schemas and allows local references', () => {
    expect(
      screenSchema({
        $defs: { id: { type: 'string', pattern: '^[a-z]+$' } },
        properties: { id: { $ref: '#/$defs/id' }, list: { items: [{ pattern: '(a*)*' }] } },
      }),
    ).toEqual([
      'unsafe pattern at #/properties/list/items/0/pattern: nested repetition (for example (a+)+) is not allowed',
    ]);
  });

  it('reports a schema the validator cannot use', async () => {
    const f = await check({ schema: { $ref: '#/$defs/missing' } }, [{ a: 1 } as never]);
    expect(['not_assessed', 'unknown']).toContain(f.outcome);
  });
});
