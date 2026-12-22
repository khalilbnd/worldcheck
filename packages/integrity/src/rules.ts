/**
 * Integrity rules: whether records agree with each other and with
 * themselves.
 *
 * Relations, identifier types, amounts and date sequences are inferred from
 * field and dataset names. Where an inference is wrong for your data, write
 * explicit declarative rules (`reference`, `checksum`, `expression`) instead
 * and leave these out with `ruleIds` or `tags`.
 *
 * Facts read:
 * - `integrity.expectedFingerprints`: object mapping dataset names to the
 *   `sha256:` fingerprints the data is expected to have.
 */
import {
  checksumValid,
  compareStrings,
  datasetFingerprint,
  maskValue,
  type ChecksumAlgorithm,
  type CodeRule,
  type Dataset,
  type EvidenceInput,
  type JsonValue,
  type RuleExecutionContext,
  type RuleResult,
  type Severity,
} from '@worldcheck/core';
import { isBlank, nameTokens, parseIsoTimestamp, topLevelFields } from '@worldcheck/core/extend';

export const INTEGRITY_RULES_VERSION = '0.1.0';

interface RuleSpec {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  remediation: string;
  run: (ctx: RuleExecutionContext) => RuleResult;
}

const noData = (ctx: RuleExecutionContext): RuleResult | undefined =>
  ctx.datasets.length === 0 ? { outcome: 'unknown', message: 'No data was supplied.' } : undefined;

/** Key text for comparisons: numbers and text compare by their text. */
function keyText(value: JsonValue | undefined): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/** A plain number from a number or numeric text such as `"12.50"`. */
function numeric(value: JsonValue | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return undefined;
}

const fieldValue = (record: Readonly<Record<string, JsonValue>>, key: string) =>
  Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

/* ------------------------------------------------------------------ */
/* Relation inference                                                  */
/* ------------------------------------------------------------------ */

export interface InferredRelation {
  dataset: string;
  field: string;
  target: string;
  targetField: string;
}

const squash = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function pluralForms(entity: string): string[] {
  const forms = [entity, `${entity}s`, `${entity}es`];
  if (entity.endsWith('y')) forms.push(`${entity.slice(0, -1)}ies`);
  return forms;
}

/**
 * Infers relations from names: `orders.customer_id` refers to
 * `customers.id` (or `customers.customer_id`) when a dataset named
 * `customer`, `customers` or similar exists.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function inferRelations(datasets: readonly Dataset[]): InferredRelation[] {
  const byName = new Map(datasets.map((d) => [squash(d.name), d]));
  const out: InferredRelation[] = [];
  for (const ds of datasets) {
    for (const field of topLevelFields(ds)) {
      const tokens = nameTokens(field);
      if (tokens.length < 2 || tokens[tokens.length - 1] !== 'id') continue;
      const entity = tokens.slice(0, -1).join('');
      for (const form of pluralForms(entity)) {
        const target = byName.get(form);
        if (target === undefined || target === ds) continue;
        const targetFields = topLevelFields(target);
        const targetField =
          targetFields.find((f) => squash(f) === 'id') ??
          targetFields.find((f) => squash(f) === squash(field));
        if (targetField === undefined) continue;
        out.push({ dataset: ds.name, field, target: target.name, targetField });
        break;
      }
    }
  }
  return out.sort(
    (a, b) => compareStrings(a.dataset, b.dataset) || compareStrings(a.field, b.field),
  );
}

/* ------------------------------------------------------------------ */
/* Identifier checksums                                                */
/* ------------------------------------------------------------------ */

/**
 * The checksum a field name suggests, if any.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function checksumForField(field: string): ChecksumAlgorithm | undefined {
  const tokens = nameTokens(field);
  const has = (...words: string[]) => tokens.some((t) => words.includes(t));
  if (has('iban')) return 'iban';
  if (has('isbn')) return 'isbn';
  if (has('gtin', 'ean', 'upc', 'barcode')) return 'gtin';
  if (has('pan', 'creditcard') || (has('card') && has('number', 'no', 'num'))) return 'luhn';
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Near duplicates                                                     */
/* ------------------------------------------------------------------ */

const isIdField = (field: string): boolean => {
  const tokens = nameTokens(field);
  const last = tokens[tokens.length - 1];
  return (
    last === 'id' ||
    tokens.some((t) => ['uuid', 'guid', 'created', 'updated', 'modified', 'timestamp'].includes(t))
  );
};

function normalized(value: JsonValue | undefined): JsonValue | undefined {
  if (typeof value === 'string') {
    const t = value.trim().replace(/\s+/g, ' ').toLowerCase();
    return t === '' ? undefined : t;
  }
  return value === null ? undefined : value;
}

/* ------------------------------------------------------------------ */
/* Line totals                                                         */
/* ------------------------------------------------------------------ */

function findField(fields: string[], test: (tokens: readonly string[], key: string) => boolean) {
  return fields.find((f) => test(nameTokens(f), f));
}

interface TotalsFields {
  quantity: string;
  price: string;
  total: string;
}

/**
 * Quantity, unit price and line total fields of a dataset, if it has all three.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function totalsFields(ds: Dataset): TotalsFields | 'adjusted' | undefined {
  const fields = topLevelFields(ds);
  const quantity = findField(fields, (t) => t.includes('quantity') || t.includes('qty'));
  const price = findField(
    fields,
    (t) =>
      (t.includes('unit') && (t.includes('price') || t.includes('cost'))) ||
      (t.length === 1 && t[0] === 'price'),
  );
  const total = findField(
    fields,
    (t) =>
      (t.includes('total') && !t.includes('order')) ||
      (t.includes('line') && t.includes('amount')) ||
      (t.includes('extended') && t.includes('price')),
  );
  if (quantity === undefined || price === undefined || total === undefined) return undefined;
  const adjustments = findField(fields, (t) =>
    t.some((x) => ['discount', 'tax', 'vat', 'shipping', 'fee', 'fees', 'rebate'].includes(x)),
  );
  if (adjustments !== undefined) return 'adjusted';
  return { quantity, price, total };
}

/* ------------------------------------------------------------------ */
/* Date sequences                                                      */
/* ------------------------------------------------------------------ */

/** Pairs of stages where the first must not be later than the second. */
const SEQUENCES: readonly [string[], string[]][] = [
  [['created'], ['updated', 'modified']],
  [
    ['start', 'begin', 'from'],
    ['end', 'until', 'to'],
  ],
  [
    ['ordered', 'order', 'placed'],
    ['shipped', 'dispatched'],
  ],
  [
    ['shipped', 'dispatched'],
    ['delivered', 'received'],
  ],
  [['ordered', 'order', 'placed'], ['delivered']],
  [['opened'], ['closed']],
  [
    ['check-in', 'checkin'],
    ['check-out', 'checkout'],
  ],
  [['issued', 'invoice'], ['due']],
];

function dateFieldsOf(ds: Dataset): string[] {
  const fields = topLevelFields(ds);
  return fields.filter((f) => {
    let seen = 0;
    let dates = 0;
    for (const r of ds.records.slice(0, 200)) {
      const v = fieldValue(r, f);
      if (isBlank(v)) continue;
      seen++;
      if (typeof v === 'string' && parseIsoTimestamp(v.trim()) !== null) dates++;
    }
    return seen > 0 && dates / seen >= 0.5;
  });
}

/**
 * Date field pairs of a dataset that should be in order.
 * @experimental May change in a minor release; see the API stability guide.
 */
export function datePairs(ds: Dataset): [string, string][] {
  const dateFields = dateFieldsOf(ds);
  const stage = (field: string, words: string[]) => {
    const tokens = nameTokens(field);
    const joined = tokens.join('-');
    return words.some((w) => (w.includes('-') ? joined.includes(w) : tokens.includes(w)));
  };
  const pairs: [string, string][] = [];
  for (const [first, second] of SEQUENCES) {
    for (const a of dateFields) {
      if (!stage(a, first)) continue;
      for (const b of dateFields) {
        if (a === b || !stage(b, second) || stage(b, first)) continue;
        if (!pairs.some(([x, y]) => x === a && y === b)) pairs.push([a, b]);
      }
    }
  }
  return pairs.sort((p, q) => compareStrings(p.join('\u0000'), q.join('\u0000')));
}

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

const SPECS: RuleSpec[] = [
  {
    id: 'integrity.references.orphans',
    title: 'References point to existing records',
    description:
      'Fields such as orders.customer_id must match a record in the dataset they name (customers.id). Relations are inferred from names.',
    severity: 'high',
    remediation:
      'Add the missing parent records, correct the references, or delete the orphaned records.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const relations = inferRelations(ctx.datasets);
      if (relations.length === 0) {
        return { outcome: 'not_applicable', message: 'No relations between datasets were found.' };
      }
      let checked = 0;
      const evidence: EvidenceInput[] = [];
      for (const rel of relations) {
        const source = ctx.dataset(rel.dataset) as Dataset;
        const target = ctx.dataset(rel.target) as Dataset;
        const known = new Set<string>();
        for (const r of target.records) {
          const k = keyText(fieldValue(r, rel.targetField));
          if (k !== undefined) known.add(k);
        }
        source.records.forEach((r, index) => {
          if ((index & 4095) === 0) ctx.checkTime();
          const value = fieldValue(r, rel.field);
          const k = keyText(value);
          if (k === undefined) return;
          checked++;
          if (!known.has(k)) {
            evidence.push({
              dataset: rel.dataset,
              record: index,
              path: rel.field,
              maskedValue: maskValue(value),
              note: `no ${rel.target} record with this ${rel.targetField}`,
              category: 'integrity.orphan',
            });
          }
        });
      }
      const list = relations.map((r) => `${r.dataset}.${r.field} → ${r.target}.${r.targetField}`);
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} references point to missing records (${list.join(', ')}).`,
          evidence,
        };
      }
      if (checked === 0) {
        return {
          outcome: 'unknown',
          message: `No reference values were found (${list.join(', ')}).`,
        };
      }
      return {
        outcome: 'pass',
        message: `All ${checked} references point to existing records (${list.join(', ')}).`,
      };
    },
  },
  {
    id: 'integrity.identifiers.checksums',
    title: 'Identifiers have valid check digits',
    description:
      'IBANs, payment card numbers, GTIN/EAN barcodes and ISBNs, found by field name, carry a correct check digit.',
    severity: 'medium',
    remediation: 'Correct the mistyped identifiers at the source.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      let checked = 0;
      const used = new Set<string>();
      const evidence: EvidenceInput[] = [];
      for (const ds of ctx.datasets) {
        for (const field of topLevelFields(ds)) {
          const algorithm = checksumForField(field);
          if (algorithm === undefined) continue;
          used.add(`${field} (${algorithm})`);
          ds.records.forEach((r, index) => {
            if ((index & 4095) === 0) ctx.checkTime();
            const value = fieldValue(r, field);
            const text =
              typeof value === 'string'
                ? value
                : typeof value === 'number' && Number.isSafeInteger(value)
                  ? String(value)
                  : undefined;
            if (text === undefined || text.trim() === '') return;
            checked++;
            if (!checksumValid(algorithm, text)) {
              evidence.push({
                dataset: ds.name,
                record: index,
                path: field,
                maskedValue: maskValue(value),
                note: `invalid ${algorithm} check digit or format`,
                category: 'integrity.checksum',
              });
            }
          });
        }
      }
      if (used.size === 0) {
        return {
          outcome: 'not_applicable',
          message: 'No identifier fields with check digits were found.',
        };
      }
      const fields = [...used].sort(compareStrings).join(', ');
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} identifiers have an invalid check digit: ${fields}.`,
          evidence,
        };
      }
      if (checked === 0)
        return { outcome: 'unknown', message: `No identifier values were found: ${fields}.` };
      return {
        outcome: 'pass',
        message: `All ${checked} identifiers have valid check digits: ${fields}.`,
      };
    },
  },
  {
    id: 'integrity.records.near-duplicates',
    title: 'No records repeat under different identifiers',
    description:
      'Records that are the same once identifiers and timestamps are ignored and text is trimmed and lower-cased. Exact duplicates are reported by quality.records.duplicates.',
    severity: 'medium',
    remediation: 'Merge the duplicate records and point references at the record you keep.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      let checked = 0;
      const evidence: EvidenceInput[] = [];
      for (const ds of ctx.datasets) {
        const fields = topLevelFields(ds).filter((f) => !isIdField(f));
        if (fields.length < 2) continue;
        const seen = new Map<string, { index: number; raw: string }>();
        ds.records.forEach((r, index) => {
          if ((index & 4095) === 0) ctx.checkTime();
          const values = fields.map((f) => normalized(fieldValue(r, f)));
          if (values.filter((v) => v !== undefined).length < 2) return;
          checked++;
          const key = JSON.stringify(values);
          const raw = JSON.stringify(r);
          const first = seen.get(key);
          if (first === undefined) {
            seen.set(key, { index, raw });
          } else if (first.raw !== raw) {
            evidence.push({
              dataset: ds.name,
              record: index,
              note: `same content as record ${first.index} apart from identifiers, case or spacing`,
              category: 'integrity.near-duplicate',
              related: [{ dataset: ds.name, record: first.index }],
            });
          }
        });
      }
      if (checked === 0) {
        return { outcome: 'not_applicable', message: 'No records with enough content to compare.' };
      }
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} records repeat an earlier record.`,
          evidence,
        };
      }
      return { outcome: 'pass', message: `No near-duplicates among ${checked} records.` };
    },
  },
  {
    id: 'integrity.amounts.line-totals',
    title: 'Line totals equal quantity times unit price',
    description:
      'In datasets with quantity, unit price and total fields (and no discount, tax or shipping fields), total = quantity × unit price within 0.01.',
    severity: 'high',
    remediation: 'Recalculate the totals, or check for missing discount or tax fields.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      let checked = 0;
      let skipped = 0;
      let applicable = false;
      const evidence: EvidenceInput[] = [];
      for (const ds of ctx.datasets) {
        const fields = totalsFields(ds);
        if (fields === undefined || fields === 'adjusted') continue;
        applicable = true;
        ds.records.forEach((r, index) => {
          if ((index & 4095) === 0) ctx.checkTime();
          const q = numeric(fieldValue(r, fields.quantity));
          const p = numeric(fieldValue(r, fields.price));
          const t = numeric(fieldValue(r, fields.total));
          if (q === undefined || p === undefined || t === undefined) {
            skipped++;
            return;
          }
          checked++;
          if (Math.abs(q * p - t) > 0.01 + 1e-9 * Math.abs(t)) {
            evidence.push({
              dataset: ds.name,
              record: index,
              path: fields.total,
              note: `${fields.total} differs from ${fields.quantity} × ${fields.price}`,
              category: 'integrity.inconsistent-total',
            });
          }
        });
      }
      if (!applicable) {
        return {
          outcome: 'not_applicable',
          message: 'No dataset has quantity, unit price and total fields without adjustments.',
        };
      }
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} line totals do not equal quantity × unit price.`,
          evidence,
        };
      }
      if (checked === 0) return { outcome: 'unknown', message: 'No line had all three numbers.' };
      return {
        outcome: 'pass',
        message: `All ${checked} line totals equal quantity × unit price.${skipped > 0 ? ` ${skipped} incomplete lines were not checked.` : ''}`,
      };
    },
  },
  {
    id: 'integrity.dates.sequence',
    title: 'Dates are in a possible order',
    description:
      'Pairs such as created/updated, start/end, ordered/shipped/delivered and opened/closed are in order within each record.',
    severity: 'medium',
    remediation: 'Correct the dates; look for swapped fields or time zone errors.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      let checked = 0;
      const used: string[] = [];
      const evidence: EvidenceInput[] = [];
      for (const ds of ctx.datasets) {
        const pairs = datePairs(ds);
        for (const [a, b] of pairs) {
          used.push(`${a} ≤ ${b}`);
          ds.records.forEach((r, index) => {
            if ((index & 4095) === 0) ctx.checkTime();
            const va = fieldValue(r, a);
            const vb = fieldValue(r, b);
            if (typeof va !== 'string' || typeof vb !== 'string') return;
            const ta = parseIsoTimestamp(va.trim());
            const tb = parseIsoTimestamp(vb.trim());
            if (ta === null || tb === null) return;
            checked++;
            if (ta > tb) {
              evidence.push({
                dataset: ds.name,
                record: index,
                path: b,
                note: `${b} is before ${a}`,
                category: 'integrity.date-order',
              });
            }
          });
        }
      }
      if (used.length === 0) {
        return { outcome: 'not_applicable', message: 'No related date fields were found.' };
      }
      const pairs = [...new Set(used)].join(', ');
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} date pairs are out of order (${pairs}).`,
          evidence,
        };
      }
      if (checked === 0)
        return { outcome: 'unknown', message: `No record had both dates (${pairs}).` };
      return { outcome: 'pass', message: `All ${checked} date pairs are in order (${pairs}).` };
    },
  },
  {
    id: 'integrity.datasets.fingerprint',
    title: 'Datasets match their expected fingerprints',
    description:
      'Each dataset hashes (SHA-256 over canonical JSON records) to the value in integrity.expectedFingerprints. This shows the data is the data that was recorded, not that it is true.',
    severity: 'high',
    remediation:
      'Find out why the data changed since its fingerprint was recorded, or record the new fingerprint.',
    run(ctx) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const expected = ctx.requireFact('integrity.expectedFingerprints');
      if (expected === null || typeof expected !== 'object' || Array.isArray(expected)) {
        return {
          outcome: 'unknown',
          message: 'Fact integrity.expectedFingerprints must map dataset names to fingerprints.',
          missingFacts: ['integrity.expectedFingerprints'],
        };
      }
      const evidence: EvidenceInput[] = [];
      const unverified: string[] = [];
      let matched = 0;
      for (const ds of [...ctx.datasets].sort((a, b) => compareStrings(a.name, b.name))) {
        const want = Object.prototype.hasOwnProperty.call(expected, ds.name)
          ? expected[ds.name]
          : undefined;
        if (typeof want !== 'string') {
          unverified.push(ds.name);
          continue;
        }
        const actual = datasetFingerprint(ds);
        if (actual === want.trim().toLowerCase()) matched++;
        else
          evidence.push({
            dataset: ds.name,
            note: `fingerprint ${actual.slice(0, 19)}… differs from expected ${want.slice(0, 19)}…`,
            category: 'integrity.fingerprint',
          });
      }
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} datasets differ from their expected fingerprints.`,
          evidence,
        };
      }
      if (unverified.length > 0) {
        return {
          outcome: 'unknown',
          message: `No expected fingerprint for: ${unverified.join(', ')}.`,
        };
      }
      return {
        outcome: 'pass',
        message: `All ${matched} datasets match their expected fingerprints.`,
      };
    },
  },
];

/** The integrity rules. */
export function integrityRules(): CodeRule[] {
  return SPECS.map((spec): CodeRule => ({
    id: spec.id,
    version: INTEGRITY_RULES_VERSION,
    domain: 'integrity',
    title: spec.title,
    description: spec.description,
    severity: spec.severity,
    status: 'approved',
    tags: ['integrity'],
    remediation: spec.remediation,
    evaluate: (ctx) => spec.run(ctx),
  }));
}

export const INTEGRITY_RULE_IDS: readonly string[] = SPECS.map((s) => s.id).sort(compareStrings);
