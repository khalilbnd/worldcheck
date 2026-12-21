import {
  Engine,
  datasetFingerprint,
  type Dataset,
  type EvaluationContext,
  type Finding,
} from '@worldcheck/core';
import { describe, expect, it } from 'vitest';
import {
  INTEGRITY_RULE_IDS,
  checksumForField,
  datePairs,
  inferRelations,
  registerIntegrity,
  totalsFields,
} from '../src/index.js';

const clock = (): Date => new Date('2026-12-21T09:00:00Z');

const customers: Dataset = {
  name: 'customers',
  records: [
    { id: 'C1', name: 'Amina Benali', city: 'Algiers', iban: 'DE89 3704 0044 0532 0130 00' },
    { id: 'C2', name: 'Lucas Martin', city: 'Paris', iban: 'DE89 3704 0044 0532 0130 01' },
    { id: 7, name: 'Sara', city: 'Oran', iban: '' },
    { id: 'C4', name: '  lucas  MARTIN', city: 'paris', iban: 'DE89 3704 0044 0532 0130 01' },
  ],
};
const orders: Dataset = {
  name: 'orders',
  records: [
    {
      order_id: 'O1',
      customer_id: 'C1',
      ean: '4006381333931',
      created_at: '2026-01-01',
      updated_at: '2026-01-02',
      order_date: '2026-01-01',
      shipped_date: '2026-01-03',
      delivered_date: '2026-01-02',
      quantity: 2,
      unit_price: '19.90',
      line_total: 39.8,
    },
    {
      order_id: 'O2',
      customer_id: 'C9',
      ean: '4006381333932',
      created_at: '2026-01-05',
      updated_at: '2026-01-04',
      order_date: '2026-01-05',
      shipped_date: null,
      delivered_date: null,
      quantity: 3,
      unit_price: 4.5,
      line_total: 14,
    },
    {
      order_id: 'O3',
      customer_id: 7,
      ean: 96385074,
      created_at: '2026-02-01',
      updated_at: '2026-02-01',
      order_date: '2026-02-01',
      shipped_date: '2026-02-02',
      delivered_date: '2026-02-03',
      quantity: 'n/a',
      unit_price: 1,
      line_total: 1,
    },
    { order_id: 'O4', customer_id: '', ean: '', quantity: 1, unit_price: 1, line_total: 1 },
  ],
};

async function evaluate(
  datasets: Dataset[],
  context: EvaluationContext = {},
): Promise<Record<string, Finding>> {
  const report = await registerIntegrity(new Engine({ clock })).evaluate({ datasets }, context);
  return Object.fromEntries(report.findings.map((f) => [f.ruleId, f]));
}

describe('inference helpers', () => {
  it('infers relations from field and dataset names', () => {
    const categories: Dataset = { name: 'Categories', records: [{ category_id: 1 }] };
    const products: Dataset = {
      name: 'products',
      records: [{ id: 1, categoryId: 1, supplier_id: 2, product_id: 3 }],
    };
    const boxes: Dataset = { name: 'boxes', records: [{ id: 'b' }] };
    const items: Dataset = { name: 'items', records: [{ box_id: 'b', product_id: 1, id: 2 }] };
    expect(inferRelations([categories, products, boxes, items])).toEqual([
      { dataset: 'items', field: 'box_id', target: 'boxes', targetField: 'id' },
      { dataset: 'items', field: 'product_id', target: 'products', targetField: 'id' },
      {
        dataset: 'products',
        field: 'categoryId',
        target: 'Categories',
        targetField: 'category_id',
      },
    ]);
    expect(inferRelations([{ name: 'orders', records: [{ order_id: 1 }] }])).toEqual([]);
    expect(
      inferRelations([
        { name: 'a', records: [{ b_id: 1 }] },
        { name: 'b', records: [{ name: 'x' }] },
      ]),
    ).toEqual([]);
  });

  it('maps field names to checksum algorithms', () => {
    expect(checksumForField('iban')).toBe('iban');
    expect(checksumForField('isbn13')).toBeUndefined();
    expect(checksumForField('book_isbn')).toBe('isbn');
    expect(checksumForField('barcode')).toBe('gtin');
    expect(checksumForField('ean')).toBe('gtin');
    expect(checksumForField('card_number')).toBe('luhn');
    expect(checksumForField('pan')).toBe('luhn');
    expect(checksumForField('card_type')).toBeUndefined();
  });

  it('finds totals fields and skips adjusted datasets', () => {
    expect(totalsFields(orders)).toEqual({
      quantity: 'quantity',
      price: 'unit_price',
      total: 'line_total',
    });
    expect(
      totalsFields({ name: 'x', records: [{ qty: 1, price: 2, total: 2, discount: 0 }] }),
    ).toBe('adjusted');
    expect(totalsFields({ name: 'x', records: [{ qty: 1, price: 2 }] })).toBeUndefined();
  });

  it('pairs dates that must be in order', () => {
    expect(datePairs(orders)).toEqual([
      ['created_at', 'updated_at'],
      ['order_date', 'delivered_date'],
      ['order_date', 'shipped_date'],
      ['shipped_date', 'delivered_date'],
    ]);
    expect(
      datePairs({
        name: 'stays',
        records: [{ check_in: '2026-01-02', check_out: '2026-01-01', valid_from: 'x' }],
      }),
    ).toEqual([['check_in', 'check_out']]);
  });
});

describe('integrity rules', () => {
  it('lists its rules and is unknown without data', async () => {
    expect(INTEGRITY_RULE_IDS).toEqual([
      'integrity.amounts.line-totals',
      'integrity.datasets.fingerprint',
      'integrity.dates.sequence',
      'integrity.identifiers.checksums',
      'integrity.records.near-duplicates',
      'integrity.references.orphans',
    ]);
    for (const f of Object.values(await evaluate([]))) expect(f.outcome).toBe('unknown');
  });

  it('reports orphaned references, matching numbers and text', async () => {
    const f = (await evaluate([customers, orders]))['integrity.references.orphans'];
    expect(f?.outcome).toBe('fail');
    expect(f?.message).toBe(
      '1 of 3 references point to missing records (orders.customer_id → customers.id).',
    );
    expect(f?.evidence[0]).toMatchObject({
      dataset: 'orders',
      record: 1,
      path: 'customer_id',
      maskedValue: '****',
      category: 'integrity.orphan',
    });
    const ok = await evaluate([customers, { name: 'orders', records: [{ customer_id: 'C1' }] }]);
    expect(ok['integrity.references.orphans']?.outcome).toBe('pass');
    const none = await evaluate([customers, { name: 'orders', records: [{ customer_id: '' }] }]);
    expect(none['integrity.references.orphans']?.outcome).toBe('unknown');
    const alone = await evaluate([customers]);
    expect(alone['integrity.references.orphans']?.outcome).toBe('not_applicable');
  });

  it('checks identifier check digits', async () => {
    const f = (await evaluate([customers, orders]))['integrity.identifiers.checksums'];
    expect(f?.outcome).toBe('fail');
    expect(f?.evidence.map((e) => [e.dataset, e.record, e.path])).toEqual([
      ['customers', 1, 'iban'],
      ['customers', 3, 'iban'],
      ['orders', 1, 'ean'],
    ]);
    const good = await evaluate([{ name: 'p', records: [{ ean: 96385074 }, { ean: true }] }]);
    expect(good['integrity.identifiers.checksums']?.outcome).toBe('pass');
    const empty = await evaluate([{ name: 'p', records: [{ ean: '' }] }]);
    expect(empty['integrity.identifiers.checksums']?.outcome).toBe('unknown');
    const none = await evaluate([{ name: 'p', records: [{ x: 1 }] }]);
    expect(none['integrity.identifiers.checksums']?.outcome).toBe('not_applicable');
  });

  it('finds near-duplicates with a link to the earlier record', async () => {
    const f = (await evaluate([customers]))['integrity.records.near-duplicates'];
    expect(f?.outcome).toBe('fail');
    expect(f?.evidence[0]).toMatchObject({
      record: 3,
      related: [{ dataset: 'customers', record: 1 }],
      category: 'integrity.near-duplicate',
    });
    const exact = await evaluate([
      { name: 'x', records: [{ a: 'p', b: 'q' }, { a: 'p', b: 'q' }, { a: 'r' }] },
    ]);
    expect(exact['integrity.records.near-duplicates']?.outcome).toBe('pass');
    const thin = await evaluate([{ name: 'x', records: [{ id: 1, a: 'p' }] }]);
    expect(thin['integrity.records.near-duplicates']?.outcome).toBe('not_applicable');
  });

  it('checks line totals', async () => {
    const f = (await evaluate([orders]))['integrity.amounts.line-totals'];
    expect(f?.outcome).toBe('fail');
    expect(f?.evidence.map((e) => e.record)).toEqual([1]);
    const ok = await evaluate([
      { ...orders, records: [orders.records[0], orders.records[2]] },
    ] as Dataset[]);
    expect(ok['integrity.amounts.line-totals']?.message).toBe(
      'All 1 line totals equal quantity × unit price. 1 incomplete lines were not checked.',
    );
    const bad = await evaluate([{ name: 'l', records: [{ qty: 'x', price: 1, total: 1 }] }]);
    expect(bad['integrity.amounts.line-totals']?.outcome).toBe('unknown');
    const adjusted = await evaluate([
      { name: 'l', records: [{ qty: 1, price: 1, total: 5, tax: 4 }] },
    ]);
    expect(adjusted['integrity.amounts.line-totals']?.outcome).toBe('not_applicable');
  });

  it('checks date order', async () => {
    const f = (await evaluate([orders]))['integrity.dates.sequence'];
    expect(f?.outcome).toBe('fail');
    expect(f?.evidence.map((e) => [e.record, e.note])).toEqual([
      [0, 'delivered_date is before shipped_date'],
      [1, 'updated_at is before created_at'],
    ]);
    const ok = await evaluate([
      { name: 'x', records: [{ start_date: '2026-01-01', end_date: '2026-01-02' }] },
    ]);
    expect(ok['integrity.dates.sequence']?.outcome).toBe('pass');
    const half = await evaluate([
      {
        name: 'x',
        records: [
          { start_date: '2026-01-01', end_date: null },
          { start_date: null, end_date: '2026-01-01' },
        ],
      },
    ]);
    expect(half['integrity.dates.sequence']?.outcome).toBe('unknown');
    const none = await evaluate([{ name: 'x', records: [{ a: 1 }] }]);
    expect(none['integrity.dates.sequence']?.outcome).toBe('not_applicable');
  });

  it('compares dataset fingerprints with expected values', async () => {
    const missing = (await evaluate([customers]))['integrity.datasets.fingerprint'];
    expect(missing?.missingFacts).toEqual(['integrity.expectedFingerprints']);
    const fp = datasetFingerprint(customers);
    const run = async (expected: unknown) =>
      (
        await evaluate([customers, orders], {
          facts: { integrity: { expectedFingerprints: expected as never } },
        })
      )['integrity.datasets.fingerprint'];
    expect((await run({ customers: fp, orders: datasetFingerprint(orders) }))?.outcome).toBe(
      'pass',
    );
    expect((await run({ customers: fp.toUpperCase().replace('SHA256', 'sha256') }))?.outcome).toBe(
      'unknown',
    );
    const changed = await run({ customers: `sha256:${'0'.repeat(64)}`, orders: 'x' });
    expect(changed?.outcome).toBe('fail');
    expect(changed?.evidence.map((e) => e.dataset)).toEqual(['customers', 'orders']);
    expect((await run(['x']))?.outcome).toBe('unknown');
  });

  it('never shows raw identifiers', async () => {
    const engine = registerIntegrity(new Engine({ clock }));
    const json = JSON.stringify(await engine.evaluate({ datasets: [customers, orders] }));
    for (const raw of ['3704 0044', 'C9', '4006381333932', 'Lucas'])
      expect(json).not.toContain(raw);
  });
});
