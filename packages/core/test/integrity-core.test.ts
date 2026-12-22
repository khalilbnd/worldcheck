import { createHash, createHmac } from 'node:crypto';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  Engine,
  RuleRegistry,
  canonicalHash,
  checksumValid,
  datasetFingerprint,
  formatReport,
  gtinValid,
  hmacSha256Hex,
  ibanValid,
  isChecksumAlgorithm,
  isbn10Valid,
  isbn13Valid,
  luhnValid,
  sha256Hex,
  type Dataset,
  type DeclarativeCheck,
  type Finding,
} from '../src/index.js';
import { Sha256, fingerprintRecords, utf8Encode } from '../src/extend.js';
import { clock, codeRule, declarativeRule } from './helpers.js';

describe('sha256', () => {
  it('matches known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex('a'.repeat(1_000_000))).toBe(
      'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
    );
  });

  it('agrees with node:crypto for any text, bytes and chunking', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 300 }), fc.nat(300), (text, cut) => {
        const expected = createHash('sha256').update(utf8Encode(text)).digest('hex');
        expect(sha256Hex(text)).toBe(expected);
        const bytes = utf8Encode(text);
        const at = Math.min(cut, bytes.length);
        const h = new Sha256().update(bytes.subarray(0, at)).update(bytes.subarray(at));
        expect(h.hex()).toBe(expected);
      }),
    );
  });

  it('encodes UTF-8 like the platform, replacing lone surrogates', () => {
    for (const text of ['é', '€', '😀', 'a\uD800b', '\uDC00']) {
      expect([...utf8Encode(text)]).toEqual([...new TextEncoder().encode(text)]);
    }
  });

  it('refuses reuse after digest', () => {
    const h = new Sha256().update('x');
    h.digest();
    expect(() => h.update('y')).toThrow(/after digest/);
    expect(() => h.digest()).toThrow(/twice/);
  });

  it('computes HMAC-SHA-256 like node:crypto, including long keys', () => {
    for (const key of ['key', 'k'.repeat(100), '']) {
      expect(hmacSha256Hex(key, 'The quick brown fox')).toBe(
        createHmac('sha256', key).update('The quick brown fox').digest('hex'),
      );
    }
  });
});

describe('canonical hashing and fingerprints', () => {
  it('ignores key order but not values or record order', () => {
    expect(canonicalHash({ a: 1, b: [2, 3] })).toBe(canonicalHash({ b: [2, 3], a: 1 }));
    expect(canonicalHash({ a: 1 })).not.toBe(canonicalHash({ a: 2 }));
    expect(canonicalHash({ a: 1 })).toMatch(/^sha256:[0-9a-f]{64}$/);
    const a = fingerprintRecords([{ x: 1, y: 2 }, { z: 3 }]);
    expect(fingerprintRecords([{ y: 2, x: 1 }, { z: 3 }])).toBe(a);
    expect(fingerprintRecords([{ z: 3 }, { x: 1, y: 2 }])).not.toBe(a);
    expect(fingerprintRecords([])).toBe(`sha256:${sha256Hex('')}`);
  });

  it('caches per records array', () => {
    const records = [{ id: 1 }];
    const ds = { name: 'd', records };
    expect(datasetFingerprint(ds)).toBe(datasetFingerprint({ records }));
    expect(datasetFingerprint(ds)).toBe(fingerprintRecords(records));
  });
});

describe('checksums', () => {
  it('validates Luhn numbers', () => {
    expect(luhnValid('4111 1111 1111 1111')).toBe(true);
    expect(luhnValid('4111-1111-1111-1112')).toBe(false);
    expect(luhnValid('79927398713')).toBe(true);
    expect(luhnValid('7')).toBe(false);
    expect(luhnValid('abc')).toBe(false);
  });

  it('validates IBANs with country lengths', () => {
    expect(ibanValid('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(ibanValid('GB82WEST12345698765432')).toBe(true);
    expect(ibanValid('gb82 west 1234 5698 7654 32')).toBe(true);
    expect(ibanValid('GB82WEST12345698765431')).toBe(false);
    expect(ibanValid('DE89370400440532013')).toBe(false); // wrong length for DE
    expect(ibanValid('ZZ6812345678')).toBe(false); // unknown country, bad check
    expect(ibanValid('DE')).toBe(false);
  });

  it('validates GTIN and ISBN', () => {
    expect(gtinValid('4006381333931')).toBe(true);
    expect(gtinValid('4006381333932')).toBe(false);
    expect(gtinValid('036000291452')).toBe(true);
    expect(gtinValid('96385074')).toBe(true);
    expect(gtinValid('123')).toBe(false);
    expect(isbn10Valid('0-306-40615-2')).toBe(true);
    expect(isbn10Valid('0-8044-2957-X')).toBe(true);
    expect(isbn10Valid('0-306-40615-3')).toBe(false);
    expect(isbn10Valid('12345')).toBe(false);
    expect(isbn13Valid('978-0-306-40615-7')).toBe(true);
    expect(isbn13Valid('4006381333931')).toBe(false); // valid EAN, not an ISBN
    expect(checksumValid('isbn', '0306406152')).toBe(true);
    expect(checksumValid('isbn', '9780306406157')).toBe(true);
    expect(checksumValid('gtin', '4006381333931')).toBe(true);
    expect(checksumValid('luhn', '79927398713')).toBe(true);
    expect(checksumValid('iban', 'DE89370400440532013000')).toBe(true);
    expect(checksumValid('isbn10', '0306406152')).toBe(true);
    expect(checksumValid('isbn13', '9780306406157')).toBe(true);
    expect(isChecksumAlgorithm('luhn')).toBe(true);
    expect(isChecksumAlgorithm('md5')).toBe(false);
  });
});

const customers: Dataset = {
  name: 'customers',
  records: [{ id: 'c1' }, { id: 'c2' }, { id: 7 }, { id: 'C3' }],
};
const orders: Dataset = {
  name: 'orders',
  records: [
    { id: 'o1', customer_id: 'c1', items: [{ sku: 'a' }, { sku: 'x' }] },
    { id: 'o2', customer_id: 'c9' },
    { id: 'o3', customer_id: '7' },
    { id: 'o4', customer_id: null },
    { id: 'o5', customer_id: { nested: true } },
    { id: 'o6', customer_id: 'c3' },
  ],
};
const products: Dataset = { name: 'products', records: [{ sku: 'a' }, { sku: 'b' }] };

async function run(
  check: DeclarativeCheck,
  datasets: Dataset[] = [customers, orders, products],
): Promise<Finding> {
  const registry = new RuleRegistry();
  registry.register(declarativeRule('t.rule', check));
  const report = await new Engine({ registry, clock }).evaluate({ datasets });
  return report.findings[0] as Finding;
}

describe('reference check', () => {
  const base = { type: 'reference', dataset: 'orders', field: 'customer_id' } as const;

  it('reports orphans, compares numbers as text and skips missing references', async () => {
    const f = await run({ ...base, target: { dataset: 'customers', field: 'id' } });
    expect(f.outcome).toBe('fail');
    expect(f.message).toBe('2 of 5 references fail: "customer_id" must match "id" in customers.');
    expect(f.evidence.map((e) => [e.record, e.maskedValue, e.category, e.note])).toEqual([
      [1, '****', 'integrity.orphan', 'no matching record in customers'],
      [5, '****', 'integrity.orphan', 'no matching record in customers'],
    ]);
  });

  it('folds case when asked and reports unusable keys as unknown', async () => {
    const f = await run({
      ...base,
      target: { dataset: 'customers', field: 'id' },
      ignoreCase: true,
    });
    expect(f.outcome).toBe('fail'); // c9 is still an orphan
    expect(f.evidence.map((e) => e.record)).toEqual([1]);
    const only = await run({ ...base, target: { dataset: 'customers', field: 'id' } }, [
      customers,
      { name: 'orders', records: [{ customer_id: { x: 1 } }, { customer_id: 'c1' }] },
    ]);
    expect(only.outcome).toBe('unknown');
    expect(only.evidence[0]?.note).toBe('not a usable key value');
  });

  it('follows wildcards and composite keys', async () => {
    const w = await run({
      type: 'reference',
      dataset: 'orders',
      field: 'items[*].sku',
      target: { dataset: 'products', field: 'sku' },
    });
    expect(w.outcome).toBe('fail');
    expect(w.evidence.map((e) => e.path)).toEqual(['items[1].sku']);
    const lines: Dataset = {
      name: 'lines',
      records: [
        { order: 'o1', line: 1 },
        { order: 'o1', line: 2 },
        { order: 'o2' },
        { order: { bad: 1 }, line: 1 },
      ],
    };
    const shipments: Dataset = { name: 'shipments', records: [{ o: 'o1', l: '1' }] };
    const c = await run(
      {
        type: 'reference',
        dataset: 'lines',
        fields: ['order', 'line'],
        target: { dataset: 'shipments', fields: ['o', 'l'] },
      },
      [lines, shipments],
    );
    expect(c.outcome).toBe('fail');
    expect(c.evidence.map((e) => [e.record, e.note])).toEqual([
      [1, 'no matching record in shipments'],
    ]);
  });

  it('is unknown when the target dataset is missing', async () => {
    const f = await run({ ...base, target: { dataset: 'accounts', field: 'id' } });
    expect(f.outcome).toBe('unknown');
    expect(f.message).toContain('"accounts" was not supplied');
  });

  it('rejects bad parameters', async () => {
    const cases: [DeclarativeCheck, string][] = [
      [{ ...base }, '"target" must be an object'],
      [{ ...base, target: ['x'] }, '"target" must be an object'],
      [{ ...base, target: { field: 'id' } }, '"target.dataset" is required'],
      [{ ...base, target: { dataset: 'c', field: 'id', extra: 1 } }, 'target: unknown parameter'],
      [
        {
          type: 'reference',
          dataset: 'orders',
          fields: ['a[*]', 'b'],
          target: { dataset: 'c', fields: ['x', 'y'] },
        },
        'wildcards are allowed only',
      ],
      [{ ...base, target: { dataset: 'c', fields: ['a', 'b'] } }, 'must have the same length'],
    ];
    for (const [check, problem] of cases) {
      const f = await run(check);
      expect([f.outcome, f.message]).toEqual(['not_assessed', expect.stringContaining(problem)]);
    }
  });
});

describe('checksum check', () => {
  const payments: Dataset = {
    name: 'payments',
    records: [
      { iban: 'DE89 3704 0044 0532 0130 00' },
      { iban: 'DE89 3704 0044 0532 0130 01' },
      { iban: '' },
      { iban: null },
      { iban: true },
      { card: 79927398713 },
      { card: 79927398714 },
    ],
  };

  it('fails wrong check digits with masked evidence', async () => {
    const f = await run({ type: 'checksum', field: 'iban', algorithm: 'iban' }, [payments]);
    expect(f.outcome).toBe('fail');
    expect(f.message).toBe('1 of 3 values fail: "iban" has a valid iban check digit.');
    expect(f.evidence[0]).toMatchObject({
      record: 1,
      maskedValue: 'D***1',
      category: 'integrity.checksum',
    });
  });

  it('accepts whole numbers and passes valid values', async () => {
    const f = await run({ type: 'checksum', field: 'card', algorithm: 'luhn' }, [
      { name: 'p', records: [{ card: 79927398713 }, { card: '4111111111111111' }] },
    ]);
    expect(f.outcome).toBe('pass');
    const g = await run({ type: 'checksum', field: 'card', algorithm: 'luhn' }, [payments]);
    expect(g.outcome).toBe('fail');
  });

  it('rejects an unknown algorithm', async () => {
    const f = await run({ type: 'checksum', field: 'iban', algorithm: 'md5' }, [payments]);
    expect(f.outcome).toBe('not_assessed');
    expect(f.message).toContain('"algorithm" must be one of luhn, iban');
  });
});

describe('evidence model and input summaries', () => {
  it('keeps category, rounded confidence and related locations', async () => {
    const registry = new RuleRegistry();
    registry.register(
      codeRule('e.rule', {
        outcome: 'fail',
        evidence: [
          {
            dataset: 'd',
            path: 'email',
            category: 'pii.email',
            confidence: 0.876,
            related: [{ dataset: 'd', record: 3, path: 'x' }, { record: 1 }],
          },
        ],
      }),
    );
    const report = await new Engine({ registry, clock }).evaluate({
      datasets: [{ name: 'd', records: [{ a: 1 }], source: { format: 'csv' } }],
    });
    expect(report.findings[0]?.evidence[0]).toEqual({
      id: 'e.rule#1',
      dataset: 'd',
      path: 'email',
      category: 'pii.email',
      confidence: 0.88,
      related: [{ dataset: 'd', record: 3, path: 'x' }, { record: 1 }],
    });
    expect(report.inputs).toEqual([
      { dataset: 'd', format: 'csv', records: 1, fingerprint: fingerprintRecords([{ a: 1 }]) },
    ]);
    expect(formatReport(report)).toContain('Inputs: d (csv, 1 record, sha256:');
    expect(formatReport(report)).toContain('[pii.email, confidence 0.88]');
  });

  it('caps related locations and rejects malformed evidence fields', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ record: i }));
    const bad = [
      { category: 5 },
      { confidence: 1.5 },
      { confidence: Number.NaN },
      { related: 'x' },
      { related: [5] },
      { related: [{ dataset: 1 }] },
      { related: [{ record: -1 }] },
      { related: [{ path: 2 }] },
    ];
    const registry = new RuleRegistry();
    registry.register(codeRule('a.many', { outcome: 'fail', evidence: [{ related: many }] }));
    bad.forEach((e, i) => {
      registry.register(codeRule(`b.bad${i}`, { outcome: 'fail', evidence: [e as never] }));
    });
    const report = await new Engine({ registry, clock, fingerprintInputs: false }).evaluate({
      datasets: [{ name: 'd', records: [] }],
    });
    const [first, ...rest] = report.findings;
    expect(first?.evidence[0]?.related).toHaveLength(10);
    for (const f of rest) expect(f.outcome).toBe('not_assessed');
    expect(report.inputs).toEqual([{ dataset: 'd', records: 0 }]);
  });
});
