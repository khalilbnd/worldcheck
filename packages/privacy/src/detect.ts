/**
 * Personal data detection.
 *
 * Each field of each dataset is scored against a list of categories using
 * two signals:
 *
 * - the field name (for example `email`, `customer_phone`, `dateOfBirth`);
 * - the share of its values that look like the category (for categories with
 *   a value test, such as email addresses or card numbers with a valid Luhn
 *   digit).
 *
 * The signals are combined as a noisy-OR: `1 - (1 - name) × (1 - value)`,
 * where `name` is the category's name weight (0 when the name does not match)
 * and `value` is 0.9 × the share of matching values. A field is reported for a
 * category when the confidence reaches the threshold (default 0.5).
 *
 * Detection is a heuristic. It can miss personal data and can flag data that
 * is not personal; results say "detected", never "contains" or "free of".
 * Free-text fields are also searched for embedded emails, phone numbers,
 * card numbers and IBANs.
 */
import {
  compareStrings,
  ibanValid,
  luhnValid,
  matchesFormat,
  type Dataset,
  type JsonValue,
} from '@worldcheck/core';
import { anyToken, isBlank, leavesOf, nameTokens, type NameMatcher } from '@worldcheck/core/extend';

/** How sensitive a category is. Ordered from least to most sensitive. */
export type Sensitivity = 'personal' | 'sensitive' | 'special-category';

/** Classification of a field or dataset: `unclassified` means nothing was detected. */
export type Classification = 'unclassified' | Sensitivity;

export const CLASSIFICATION_ORDER: readonly Classification[] = [
  'unclassified',
  'personal',
  'sensitive',
  'special-category',
];

export interface PiiCategory {
  /** Category id, for example `email` or `special.health`. */
  id: string;
  label: string;
  sensitivity: Sensitivity;
  /** Field-name test. */
  name: NameMatcher;
  /** Confidence contributed by a matching field name. */
  nameWeight: number;
  /** Value test, when the values themselves are recognisable. */
  value?: (text: string) => boolean;
  /**
   * When true, the value signal counts only if the name also matches (dates
   * are not birth dates unless the field says so).
   */
  valueNeedsName?: boolean;
}

const tokensHave =
  (...groups: string[][]): NameMatcher =>
  (tokens) =>
    groups.every((group) => tokens.some((t) => group.includes(t)));

const either =
  (...matchers: NameMatcher[]): NameMatcher =>
  (tokens, key) =>
    matchers.some((m) => m(tokens, key));

const joinedKey =
  (...keys: string[]): NameMatcher =>
  (_tokens, key) =>
    keys.includes(key.toLowerCase().replace(/[^a-z0-9]/g, ''));

const digitsOf = (text: string): string => text.replace(/\D/g, '');

/**
 * A phone number as people write it: optional +, 8 to 15 digits, common separators.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function looksLikePhone(text: string): boolean {
  const t = text.trim();
  if (!/^\+?[\d\s().-]{7,24}$/.test(t)) return false;
  // Dates and times such as 2026-11-30 or 30.11.2026 are not phone numbers.
  if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(t) || /^\d{4}-\d{2}-\d{2}[ T]/.test(t)) return false;
  const digits = digitsOf(t).length;
  if (digits < 8 || digits > 15) return false;
  // Plain long digit runs are more often ids or amounts than phone numbers.
  return t.startsWith('+') || t.startsWith('0') || /[\s().-]/.test(t);
}

/**
 * 13 to 19 digits (spaces or hyphens allowed) with a valid Luhn check digit.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function looksLikeCardNumber(text: string): boolean {
  const t = text.trim();
  if (!/^[\d\s-]{13,23}$/.test(t)) return false;
  const digits = digitsOf(t);
  return digits.length >= 13 && digits.length <= 19 && luhnValid(digits);
}

const special = (id: string, label: string, name: NameMatcher): PiiCategory => ({
  id: `special.${id}`,
  label,
  sensitivity: 'special-category',
  name,
  nameWeight: 0.8,
});

/** The built-in categories. */
export const PII_CATEGORIES: readonly PiiCategory[] = [
  {
    id: 'email',
    label: 'email address',
    sensitivity: 'personal',
    name: anyToken('email', 'mail', 'emailaddress'),
    nameWeight: 0.6,
    value: (t) => matchesFormat('email', t.trim()),
  },
  {
    id: 'phone',
    label: 'phone number',
    sensitivity: 'personal',
    name: anyToken('phone', 'tel', 'telephone', 'mobile', 'cell', 'fax', 'msisdn', 'phonenumber'),
    nameWeight: 0.6,
    value: looksLikePhone,
  },
  {
    id: 'person-name',
    label: 'person name',
    sensitivity: 'personal',
    name: either(
      tokensHave(
        ['name'],
        [
          'first',
          'last',
          'full',
          'given',
          'family',
          'middle',
          'maiden',
          'customer',
          'contact',
          'person',
          'holder',
        ],
      ),
      joinedKey(
        'firstname',
        'lastname',
        'surname',
        'forename',
        'fullname',
        'givenname',
        'familyname',
      ),
    ),
    nameWeight: 0.8,
  },
  {
    id: 'postal-address',
    label: 'postal address',
    sensitivity: 'personal',
    name: anyToken('address', 'street', 'addr', 'city', 'postcode', 'postal', 'zip', 'zipcode'),
    nameWeight: 0.6,
  },
  {
    id: 'date-of-birth',
    label: 'date of birth',
    sensitivity: 'personal',
    name: either(anyToken('birth', 'dob', 'birthday', 'birthdate'), joinedKey('dateofbirth')),
    nameWeight: 0.7,
    value: (t) =>
      /^\d{4}-\d{2}-\d{2}/.test(t.trim()) || /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(t.trim()),
    valueNeedsName: true,
  },
  {
    id: 'ip-address',
    label: 'IP address',
    sensitivity: 'personal',
    name: either(anyToken('ip', 'ipv4', 'ipv6'), joinedKey('ipaddress', 'ipaddr')),
    nameWeight: 0.6,
    value: (t) => matchesFormat('ipv4', t.trim()) || matchesFormat('ipv6', t.trim()),
  },
  {
    id: 'geolocation',
    label: 'location coordinates',
    sensitivity: 'personal',
    name: anyToken(
      'lat',
      'latitude',
      'lng',
      'lon',
      'longitude',
      'geo',
      'geolocation',
      'coordinates',
      'gps',
    ),
    nameWeight: 0.7,
  },
  {
    id: 'gender',
    label: 'gender',
    sensitivity: 'personal',
    name: anyToken('gender', 'sex'),
    nameWeight: 0.7,
  },
  {
    id: 'national-id',
    label: 'government identifier',
    sensitivity: 'sensitive',
    name: either(
      anyToken('ssn', 'nin', 'nino', 'passport', 'nif', 'nir', 'cpf', 'idcard', 'nationalid'),
      tokensHave(
        ['national', 'social', 'identity', 'tax', 'driver', 'drivers'],
        ['id', 'number', 'security', 'card', 'license', 'licence', 'no'],
      ),
    ),
    nameWeight: 0.8,
  },
  {
    id: 'payment-card',
    label: 'payment card number',
    sensitivity: 'sensitive',
    name: either(
      anyToken('pan', 'creditcard', 'cc'),
      tokensHave(['card'], ['number', 'no', 'num', 'pan']),
    ),
    nameWeight: 0.5,
    value: looksLikeCardNumber,
  },
  {
    id: 'bank-account',
    label: 'bank account number',
    sensitivity: 'sensitive',
    name: either(anyToken('iban'), tokensHave(['bank', 'account'], ['account', 'number', 'no'])),
    nameWeight: 0.6,
    value: (t) => ibanValid(t),
  },
  special(
    'health',
    'health data',
    anyToken(
      'health',
      'medical',
      'diagnosis',
      'illness',
      'disease',
      'allergy',
      'allergies',
      'disability',
      'medication',
      'prescription',
      'pregnancy',
      'symptoms',
      'bloodtype',
    ),
  ),
  special(
    'religion',
    'religious or philosophical beliefs',
    anyToken('religion', 'religious', 'faith', 'belief', 'beliefs'),
  ),
  special(
    'ethnicity',
    'racial or ethnic origin',
    anyToken('ethnic', 'ethnicity', 'race', 'racial'),
  ),
  special('political', 'political opinions', anyToken('political', 'politics')),
  special(
    'sexual-orientation',
    'sex life or sexual orientation',
    either(tokensHave(['sexual'], ['orientation', 'life', 'preference']), anyToken('orientation')),
  ),
  special(
    'trade-union',
    'trade union membership',
    either(tokensHave(['union'], ['trade', 'member', 'membership']), anyToken('tradeunion')),
  ),
  special(
    'biometric',
    'biometric data',
    anyToken('biometric', 'biometrics', 'faceprint', 'retina', 'iris', 'voiceprint'),
  ),
  special('genetic', 'genetic data', anyToken('genetic', 'dna', 'genome', 'genotype')),
];

/** Field names that usually hold free text. */
const FREE_TEXT: NameMatcher = anyToken(
  'note',
  'notes',
  'comment',
  'comments',
  'description',
  'remarks',
  'remark',
  'message',
  'text',
  'body',
  'memo',
  'details',
  'feedback',
);

/** Patterns searched inside free text, with a confirming test. */
const EMBEDDED: readonly { category: string; pattern: RegExp; confirm: (m: string) => boolean }[] =
  [
    {
      category: 'email',
      pattern: /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,8}/g,
      confirm: (m) => matchesFormat('email', m),
    },
    {
      category: 'payment-card',
      pattern: /\b\d(?:[ -]?\d){12,18}\b/g,
      confirm: looksLikeCardNumber,
    },
    {
      category: 'bank-account',
      pattern: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g,
      confirm: ibanValid,
    },
    {
      category: 'phone',
      pattern: /(?:\+|\b0)\d(?:[ ().-]{0,2}\d){6,14}\b/g,
      confirm: looksLikePhone,
    },
  ];

export interface CategoryMatch {
  category: string;
  sensitivity: Sensitivity;
  /** 0 to 1, two decimals. */
  confidence: number;
  /** Why: `name` and/or `values n/m`. */
  signals: string[];
}

export interface FieldDetection {
  dataset: string;
  /** Field path; array positions appear as `[*]`. */
  path: string;
  /** Non-blank values seen (up to the sample size). */
  values: number;
  /** Categories at or above the threshold, most confident first. */
  categories: CategoryMatch[];
  classification: Classification;
}

export interface EmbeddedMatch {
  dataset: string;
  record: number;
  /** Concrete field path, for example `notes` or `items[2].comment`. */
  path: string;
  category: string;
  /** The matched text; for masking only, never put it in a report as is. */
  text: string;
}

export interface DetectionResult {
  fields: FieldDetection[];
  /** Personal data found inside free-text fields. */
  embedded: EmbeddedMatch[];
  /** Highest classification per dataset. */
  datasets: { dataset: string; classification: Classification }[];
}

export interface DetectionOptions {
  /** Minimum confidence to report a category. Default 0.5. */
  threshold?: number;
  /** Values examined per field for the value signal. Default 1000. */
  sampleSize?: number;
  /** Search free-text fields for embedded personal data. Default true. */
  scanFreeText?: boolean;
  /** Embedded matches kept. Default 10 000. */
  maxEmbedded?: number;
  /** Extra categories, checked after the built-in ones. */
  categories?: readonly PiiCategory[];
}

const MAX_TEXT_SCAN = 10_000;

const round2 = (x: number): number => Math.round(x * 100) / 100;

export function maxClassification(a: Classification, b: Classification): Classification {
  return CLASSIFICATION_ORDER.indexOf(a) >= CLASSIFICATION_ORDER.indexOf(b) ? a : b;
}

function valueText(value: JsonValue): string | undefined {
  if (typeof value === 'string') return value.length > MAX_TEXT_SCAN ? undefined : value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

interface FieldStats {
  key: string;
  values: number;
  samples: string[];
  freeText: boolean;
  longText: number;
}

const resultCache = new WeakMap<readonly unknown[], Map<string, DetectionResult>>();

/** Detects personal data in datasets. Results are deterministic and sorted. */
export function detectPersonalData(
  datasets: readonly Dataset[],
  options: DetectionOptions = {},
): DetectionResult {
  const threshold = options.threshold ?? 0.5;
  const sampleSize = options.sampleSize ?? 1000;
  const scanFreeText = options.scanFreeText ?? true;
  const maxEmbedded = options.maxEmbedded ?? 10_000;
  if (!(threshold > 0 && threshold <= 1)) throw new RangeError('threshold must be in (0, 1]');
  if (!Number.isInteger(sampleSize) || sampleSize < 1) {
    throw new RangeError('sampleSize must be a positive integer');
  }
  const categories = [...PII_CATEGORIES, ...(options.categories ?? [])];
  const result: DetectionResult = { fields: [], embedded: [], datasets: [] };
  for (const dataset of [...datasets].sort((a, b) => compareStrings(a.name, b.name))) {
    const one = detectDataset(
      dataset,
      categories,
      threshold,
      sampleSize,
      scanFreeText,
      maxEmbedded,
    );
    result.fields.push(...one.fields);
    for (const e of one.embedded) {
      if (result.embedded.length < maxEmbedded) result.embedded.push(e);
    }
    result.datasets.push(...one.datasets);
  }
  return result;
}

/**
 * `detectPersonalData` with default options for one dataset, cached per
 * records array, so several rules can share one scan.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function detectCached(dataset: Dataset, options: DetectionOptions = {}): DetectionResult {
  const key = JSON.stringify([
    dataset.name,
    options.threshold,
    options.sampleSize,
    options.scanFreeText,
    options.maxEmbedded,
    (options.categories ?? []).map((c) => c.id),
  ]);
  let byOptions = resultCache.get(dataset.records);
  if (byOptions === undefined) {
    byOptions = new Map();
    resultCache.set(dataset.records, byOptions);
  }
  let result = byOptions.get(key);
  if (result === undefined) {
    result = detectPersonalData([dataset], options);
    byOptions.set(key, result);
  }
  return result;
}

function detectDataset(
  dataset: Dataset,
  categories: readonly PiiCategory[],
  threshold: number,
  sampleSize: number,
  scanFreeText: boolean,
  maxEmbedded: number,
): DetectionResult {
  const stats = new Map<string, FieldStats>();
  const leaves = leavesOf(dataset);
  for (const recordLeaves of leaves) {
    for (const leaf of recordLeaves) {
      let s = stats.get(leaf.pattern);
      if (s === undefined) {
        const key = leaf.key === '' ? leaf.pattern : leaf.key;
        s = { key, values: 0, samples: [], freeText: FREE_TEXT(nameTokens(key), key), longText: 0 };
        stats.set(leaf.pattern, s);
      }
      if (isBlank(leaf.value)) continue;
      s.values++;
      const text = valueText(leaf.value);
      if (text === undefined) continue;
      if (text.length > 40 && text.includes(' ')) s.longText++;
      if (s.samples.length < sampleSize) s.samples.push(text);
    }
  }

  const fields: FieldDetection[] = [];
  const freeTextPatterns = new Set<string>();
  for (const [pattern, s] of [...stats.entries()].sort((a, b) => compareStrings(a[0], b[0]))) {
    const tokens = nameTokens(s.key);
    const matches: CategoryMatch[] = [];
    for (const c of categories) {
      const nameHit = c.name(tokens, s.key);
      let valueScore = 0;
      const signals: string[] = [];
      if (nameHit) signals.push('name');
      if (c.value !== undefined && s.samples.length > 0 && (nameHit || c.valueNeedsName !== true)) {
        const test = c.value;
        const hits = s.samples.filter((t) => test(t)).length;
        if (hits > 0) {
          valueScore = hits / s.samples.length;
          signals.push(`values ${hits}/${s.samples.length}`);
        }
      }
      const confidence = round2(1 - (1 - (nameHit ? c.nameWeight : 0)) * (1 - 0.9 * valueScore));
      if (confidence >= threshold) {
        matches.push({ category: c.id, sensitivity: c.sensitivity, confidence, signals });
      }
    }
    matches.sort((a, b) => b.confidence - a.confidence || compareStrings(a.category, b.category));
    const classification = matches.reduce<Classification>(
      (acc, m) => maxClassification(acc, m.sensitivity),
      'unclassified',
    );
    // Free text: named like it, or mostly long text with spaces.
    const isFreeText = s.freeText || (s.values > 0 && s.longText / s.values >= 0.5);
    if (isFreeText) freeTextPatterns.add(pattern);
    if (matches.length > 0) {
      fields.push({
        dataset: dataset.name,
        path: pattern,
        values: s.values,
        categories: matches,
        classification,
      });
    }
  }

  const embedded: EmbeddedMatch[] = [];
  if (scanFreeText && freeTextPatterns.size > 0) {
    leaves.forEach((recordLeaves, record) => {
      for (const leaf of recordLeaves) {
        if (!freeTextPatterns.has(leaf.pattern) || typeof leaf.value !== 'string') continue;
        const text = leaf.value.slice(0, MAX_TEXT_SCAN);
        const taken: [number, number][] = [];
        for (const { category, pattern, confirm } of EMBEDDED) {
          for (const m of text.matchAll(pattern)) {
            const start = m.index;
            const end = start + m[0].length;
            if (taken.some(([a, b]) => start < b && end > a)) continue;
            if (!confirm(m[0])) continue;
            taken.push([start, end]);
            if (embedded.length < maxEmbedded) {
              embedded.push({
                dataset: dataset.name,
                record,
                path: leaf.path,
                category,
                text: m[0],
              });
            }
          }
        }
      }
    });
  }
  embedded.sort(
    (a, b) =>
      a.record - b.record ||
      compareStrings(a.path, b.path) ||
      compareStrings(a.category, b.category),
  );

  let classification = fields.reduce<Classification>(
    (acc, f) => maxClassification(acc, f.classification),
    'unclassified',
  );
  if (embedded.length > 0) classification = maxClassification(classification, 'personal');
  for (const e of embedded) {
    const c = categories.find((x) => x.id === e.category);
    if (c !== undefined) classification = maxClassification(classification, c.sensitivity);
  }
  return { fields, embedded, datasets: [{ dataset: dataset.name, classification }] };
}
