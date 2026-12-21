import { Engine, type Dataset, type EvaluationContext, type Finding } from '@worldcheck/core';
import { describe, expect, it } from 'vitest';
import {
  PRIVACY_RULE_IDS,
  detectCached,
  detectPersonalData,
  looksLikeCardNumber,
  looksLikePhone,
  maskDataset,
  maskFor,
  maxClassification,
  pseudonymize,
  registerPrivacy,
  type FieldDetection,
} from '../src/index.js';

const clock = (): Date => new Date('2026-12-21T09:00:00Z');

const people: Dataset = {
  name: 'people',
  records: [
    {
      id: 'p1',
      firstName: 'Amina',
      surname: 'Benali',
      email: 'amina@example.com',
      mobile: '+213 555 12 34 56',
      dob: '1988-04-12',
      passport_number: 'X1234567',
      iban: 'DE89 3704 0044 0532 0130 00',
      card_no: '4111 1111 1111 1111',
      ip: '192.0.2.10',
      lat: 36.75,
      gender: 'F',
      allergies: 'peanuts',
      religion: 'none given',
      created_at: '2021-01-01',
      last_login: '2022-02-01',
      notes: 'Call +213 770 11 22 33 or write to amina.private@example.net about order 12',
      items: [{ contact_email: 'a@example.com' }],
      amount: 1200,
    },
    {
      id: 'p2',
      firstName: 'Lucas',
      surname: 'Martin',
      email: 'lucas@example.org',
      mobile: '06 12 34 56 78',
      dob: '1975-09-30',
      passport_number: 'Y7654321',
      iban: '',
      card_no: null,
      ip: '2001:db8::1',
      lat: 48.85,
      gender: 'M',
      allergies: '',
      religion: '',
      created_at: '2026-01-01',
      last_login: '2026-12-01',
      notes: 'Paid with card 5500 0000 0000 0004, IBAN GB82 WEST 1234 5698 7654 32',
      items: [],
      amount: 15,
    },
  ],
};

const detection = detectPersonalData([people]);
const field = (path: string): FieldDetection | undefined =>
  detection.fields.find((f) => f.path === path);
const top = (path: string) => field(path)?.categories[0];

describe('detection', () => {
  it('finds categories by name and by value, with confidence and signals', () => {
    expect(top('email')).toEqual({
      category: 'email',
      sensitivity: 'personal',
      confidence: 0.96,
      signals: ['name', 'values 2/2'],
    });
    expect(top('firstName')?.category).toBe('person-name');
    expect(top('surname')?.category).toBe('person-name');
    expect(top('mobile')?.category).toBe('phone');
    expect(top('dob')).toMatchObject({ category: 'date-of-birth', confidence: 0.97 });
    expect(top('passport_number')).toMatchObject({
      category: 'national-id',
      sensitivity: 'sensitive',
    });
    expect(top('iban')?.category).toBe('bank-account');
    expect(top('card_no')?.category).toBe('payment-card');
    expect(top('ip')?.category).toBe('ip-address');
    expect(top('lat')?.category).toBe('geolocation');
    expect(top('gender')?.category).toBe('gender');
    expect(top('allergies')).toMatchObject({
      category: 'special.health',
      sensitivity: 'special-category',
    });
    expect(top('religion')?.category).toBe('special.religion');
    expect(top('items[*].contact_email')?.category).toBe('email');
    for (const plain of ['id', 'created_at', 'last_login', 'amount', 'notes']) {
      expect(field(plain), plain).toBeUndefined();
    }
  });

  it('classifies fields and datasets by their most sensitive category', () => {
    expect(field('email')?.classification).toBe('personal');
    expect(field('iban')?.classification).toBe('sensitive');
    expect(field('allergies')?.classification).toBe('special-category');
    expect(detection.datasets).toEqual([{ dataset: 'people', classification: 'special-category' }]);
    expect(maxClassification('personal', 'unclassified')).toBe('personal');
    expect(maxClassification('unclassified', 'sensitive')).toBe('sensitive');
  });

  it('finds personal data inside free text', () => {
    expect(detection.embedded.map((e) => [e.record, e.path, e.category])).toEqual([
      [0, 'notes', 'email'],
      [0, 'notes', 'phone'],
      [1, 'notes', 'bank-account'],
      [1, 'notes', 'payment-card'],
    ]);
  });

  it('detects by values alone when the name says nothing', () => {
    const ds: Dataset = {
      name: 'x',
      records: [
        { c1: 'a@b.co', c2: 'free text with many words in it, really quite long', c3: 'x' },
      ],
    };
    const r = detectPersonalData([ds]);
    expect(
      r.fields.map((f) => [f.path, f.categories[0]?.category, f.categories[0]?.confidence]),
    ).toEqual([['c1', 'email', 0.9]]);
    // Long text with spaces counts as free text even without a telling name.
    const t = detectPersonalData([
      { name: 'y', records: [{ c2: 'please reach me at someone@example.com any time this week' }] },
    ]);
    expect(t.embedded.map((e) => e.category)).toEqual(['email']);
    expect(detectPersonalData([ds], { scanFreeText: false }).embedded).toEqual([]);
  });

  it('honours threshold, sample size, limits and extra categories', () => {
    expect(detectPersonalData([people], { threshold: 0.99 }).fields).toEqual([]);
    const sampled = detectPersonalData([people], { sampleSize: 1 });
    expect(sampled.fields.find((f) => f.path === 'email')?.categories[0]?.signals).toEqual([
      'name',
      'values 1/1',
    ]);
    expect(detectPersonalData([people], { maxEmbedded: 1 }).embedded).toHaveLength(1);
    const custom = detectPersonalData([people], {
      categories: [
        {
          id: 'loyalty-number',
          label: 'loyalty number',
          sensitivity: 'personal',
          name: (tokens) => tokens.includes('amount'),
          nameWeight: 0.9,
        },
      ],
    });
    expect(custom.fields.find((f) => f.path === 'amount')?.categories[0]?.category).toBe(
      'loyalty-number',
    );
    expect(() => detectPersonalData([people], { threshold: 0 })).toThrow(RangeError);
    expect(() => detectPersonalData([people], { sampleSize: 0 })).toThrow(RangeError);
  });

  it('caches per dataset and options', () => {
    const a = detectCached(people);
    expect(detectCached(people)).toBe(a);
    expect(detectCached(people, { threshold: 0.9 })).not.toBe(a);
  });

  it('tells phone numbers and card numbers apart from look-alikes', () => {
    expect(looksLikePhone('+213 555 12 34 56')).toBe(true);
    expect(looksLikePhone('0555123456')).toBe(true);
    expect(looksLikePhone('2026-11-30')).toBe(false);
    expect(looksLikePhone('30.11.2026')).toBe(false);
    expect(looksLikePhone('2026-11-30 10:00')).toBe(false);
    expect(looksLikePhone('123456789')).toBe(false); // plain digit run
    expect(looksLikePhone('12-34')).toBe(false);
    expect(looksLikePhone('+1 234 567 890 123 456 78')).toBe(false); // too many digits
    expect(looksLikeCardNumber('4111111111111111')).toBe(true);
    expect(looksLikeCardNumber('4111111111111112')).toBe(false);
    expect(looksLikeCardNumber('4111-1111')).toBe(false);
  });
});

describe('masking', () => {
  it('masks by category without revealing the value', () => {
    expect(maskFor('email', 'amina.benali@example.com')).toBe('a***@***.com');
    expect(maskFor('email', 'local@host')).toBe('l***@***');
    expect(maskFor('email', 'not-an-email')).toBe('n***l');
    expect(maskFor('phone', '+213 555 12 34 56')).toBe('***56');
    expect(maskFor('phone', '123')).toBe('****');
    expect(maskFor('payment-card', '4111 1111 1111 1111')).toBe('****1111');
    expect(maskFor('payment-card', '4111')).toBe('****');
    expect(maskFor('bank-account', 'de89 3704 0044 0532 0130 00')).toBe('DE***3000');
    expect(maskFor('bank-account', 'DE89')).toBe('****');
    expect(maskFor('date-of-birth', '1988-04-12')).toBe('****-**-**');
    for (const c of [
      'national-id',
      'person-name',
      'postal-address',
      'geolocation',
      'special.health',
    ]) {
      expect(maskFor(c, 'Benali')).toBe('****');
    }
    expect(maskFor('gender', 'female')).toBe('f***e');
    expect(maskFor('email', null)).toBe('null');
    expect(maskFor('geolocation', 36.75)).toBe('****');
  });

  it('pseudonymizes with a key, deterministically', () => {
    const key = 'a-secret-key-of-enough-length';
    expect(pseudonymize('amina@example.com', key)).toMatch(/^tok_[0-9a-f]{16}$/);
    expect(pseudonymize('amina@example.com', key)).toBe(pseudonymize('amina@example.com', key));
    expect(pseudonymize('amina@example.com', key)).not.toBe(
      pseudonymize('amina@example.com', `${key}!`),
    );
    expect(() => pseudonymize('x', 'short')).toThrow(RangeError);
  });

  it('masks, redacts or pseudonymizes a dataset copy', () => {
    const masked = maskDataset(people, detection);
    const r0 = masked.records[0] as Record<string, unknown>;
    expect(r0['email']).toBe('a***@***.com');
    expect(r0['iban']).toBe('DE***3000');
    expect(r0['id']).toBe('p1');
    expect(r0['notes']).toBe('Call ***33 or write to a***@***.net about order 12');
    expect((r0['items'] as Record<string, unknown>[])[0]?.['contact_email']).toBe('a***@***.com');
    expect((people.records[0] as Record<string, unknown>)['email']).toBe('amina@example.com');
    const r1 = masked.records[1] as Record<string, unknown>;
    expect(r1['card_no']).toBeNull();
    expect(r1['notes']).toBe('Paid with card ****0004, IBAN GB***5432');

    const redacted = maskDataset(people, detection, { strategy: 'redact' });
    expect((redacted.records[0] as Record<string, unknown>)['email']).toBe('[REDACTED]');
    const tokens = maskDataset(people, detection, {
      strategy: 'pseudonymize',
      key: 'a-secret-key-of-enough-length',
    });
    expect((tokens.records[0] as Record<string, unknown>)['email']).toMatch(/^tok_/);
    expect(() => maskDataset(people, detection, { strategy: 'pseudonymize' })).toThrow(RangeError);
    expect(maskDataset({ ...people, source: { format: 'csv' } }, detection).source).toEqual({
      format: 'csv',
    });
  });
});

async function evaluate(
  datasets: Dataset[],
  context: EvaluationContext = {},
): Promise<Record<string, Finding>> {
  const engine = registerPrivacy(new Engine({ clock }));
  const report = await engine.evaluate({ datasets }, { asOf: '2026-12-21', ...context });
  return Object.fromEntries(report.findings.map((f) => [f.ruleId, f]));
}

describe('privacy rules', () => {
  it('lists its rules', () => {
    expect(PRIVACY_RULE_IDS).toEqual([
      'privacy.free-text.personal-data',
      'privacy.government-ids.basis',
      'privacy.inventory.declared',
      'privacy.payment-cards.unmasked',
      'privacy.retention.period',
      'privacy.special-category.basis',
    ]);
  });

  it('is unknown without data and when facts are missing', async () => {
    const empty = await evaluate([]);
    for (const f of Object.values(empty)) expect(f.outcome).toBe('unknown');
    const f = await evaluate([people]);
    expect(f['privacy.inventory.declared']).toMatchObject({
      outcome: 'unknown',
      missingFacts: ['privacy.declaredFields'],
    });
    expect(f['privacy.special-category.basis']?.missingFacts).toEqual([
      'privacy.specialCategoryBasis',
    ]);
    expect(f['privacy.government-ids.basis']?.missingFacts).toEqual(['privacy.governmentIdBasis']);
    expect(f['privacy.retention.period']?.missingFacts).toEqual(['privacy.retentionDays']);
  });

  it('rejects facts of the wrong shape as unknown', async () => {
    const f = await evaluate([people], {
      facts: {
        privacy: {
          declaredFields: 'email',
          specialCategoryBasis: '  ',
          governmentIdBasis: 5,
          retentionDays: -1,
        },
      },
    });
    expect(f['privacy.inventory.declared']?.message).toContain('must be a list of field paths');
    expect(f['privacy.special-category.basis']).toMatchObject({
      outcome: 'unknown',
      message: 'Fact privacy.specialCategoryBasis must be non-empty text.',
    });
    expect(f['privacy.special-category.basis']?.evidence.length).toBeGreaterThan(0);
    expect(f['privacy.government-ids.basis']?.outcome).toBe('unknown');
    expect(f['privacy.retention.period']?.message).toContain('positive number of days');
  });

  it('evaluates with facts supplied', async () => {
    const declaredAll = detection.fields.map((f) => `${f.dataset}.${f.path}`);
    const f = await evaluate([people], {
      facts: {
        privacy: {
          declaredFields: declaredAll,
          specialCategoryBasis: 'explicit consent',
          governmentIdBasis: 'identity verification',
          retentionDays: 365,
        },
      },
    });
    expect(f['privacy.inventory.declared']?.outcome).toBe('pass');
    expect(f['privacy.special-category.basis']?.outcome).toBe('pass');
    expect(f['privacy.special-category.basis']?.message).toContain('needs human review');
    expect(f['privacy.government-ids.basis']?.outcome).toBe('pass');
    const retention = f['privacy.retention.period'];
    expect(retention?.outcome).toBe('fail');
    expect(retention?.evidence.map((e) => [e.record, e.path])).toEqual([[0, 'last_login']]);
    const cards = f['privacy.payment-cards.unmasked'];
    expect(cards?.outcome).toBe('fail');
    expect(cards?.evidence.map((e) => [e.record, e.maskedValue, e.note])).toEqual([
      [0, '****1111', 'full card number'],
      [1, '****0004', 'full card number in free text'],
    ]);
    const text = f['privacy.free-text.personal-data'];
    expect(text?.outcome).toBe('fail');
    expect(text?.message).toBe('4 pieces of personal data were found in free text.');

    const partial = await evaluate([people], {
      facts: { privacy: { declaredFields: ['email', 'people.mobile'] } },
    });
    expect(partial['privacy.inventory.declared']?.outcome).toBe('fail');
    const first = partial['privacy.inventory.declared']?.evidence[0];
    expect(first?.dataset).toBe('people');
    expect(first?.category).toMatch(/^pii\./);
    expect(typeof first?.confidence).toBe('number');
  });

  it('is not applicable when there is nothing to judge, and passes clean data', async () => {
    const plain: Dataset = { name: 'stock', records: [{ sku: 'A1', qty: 3 }] };
    const f = await evaluate([plain]);
    expect(f['privacy.inventory.declared']?.outcome).toBe('not_applicable');
    expect(f['privacy.special-category.basis']?.outcome).toBe('not_applicable');
    expect(f['privacy.government-ids.basis']?.outcome).toBe('not_applicable');
    expect(f['privacy.payment-cards.unmasked']?.outcome).toBe('not_applicable');
    expect(f['privacy.retention.period']?.outcome).toBe('not_applicable');
    expect(f['privacy.free-text.personal-data']?.outcome).toBe('pass');

    const tokens: Dataset = {
      name: 'payments',
      records: [{ card_number: '4111111111111112', email: 'x@example.com', updated_at: 'n/a' }],
    };
    const g = await evaluate([tokens], { facts: { privacy: { retentionDays: 30 } } });
    expect(g['privacy.payment-cards.unmasked']).toMatchObject({
      outcome: 'pass',
      message: 'Card fields hold no full card numbers.',
    });
    expect(g['privacy.retention.period']?.outcome).toBe('not_applicable');
  });

  it('is unknown for retention when some records have no readable date', async () => {
    const ds: Dataset = {
      name: 'members',
      records: [
        { email: 'a@example.com', updated_at: '2026-12-01' },
        { email: 'b@example.com', updated_at: '2026-12-02' },
        { email: 'c@example.com', updated_at: 'soon' },
      ],
    };
    const f = await evaluate([ds], { facts: { privacy: { retentionDays: 30 } } });
    expect(f['privacy.retention.period']).toMatchObject({
      outcome: 'unknown',
      message:
        'All 2 dated records are within the 30-day retention period. 1 records had no readable date.',
    });
    const clean = await evaluate([{ ...ds, records: ds.records.slice(0, 2) }], {
      facts: { privacy: { retentionDays: 30 } },
    });
    expect(clean['privacy.retention.period']?.outcome).toBe('pass');
  });

  it('never puts raw personal values in the report', async () => {
    const engine = registerPrivacy(new Engine({ clock }));
    const report = await engine.evaluate(
      { datasets: [people] },
      { facts: { privacy: { declaredFields: [], retentionDays: 10 } } },
    );
    const json = JSON.stringify(report);
    for (const raw of [
      'amina@example.com',
      'Benali',
      '555 12 34 56',
      '4111 1111 1111 1111',
      '5500 0000 0000 0004',
      'X1234567',
      'amina.private@example.net',
      '770 11 22 33',
      'GB82 WEST',
      'peanuts',
      '1988-04-12',
    ]) {
      expect(json, raw).not.toContain(raw);
    }
  });
});
