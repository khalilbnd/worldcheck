/**
 * Generic data quality rules. They need no configuration: each looks at
 * whatever datasets are supplied. Rules that look for particular kinds of
 * field (email, phone, dates, …) find them by field name; when no such
 * field exists the rule is `not_applicable`.
 *
 * Evidence never carries raw values: only dataset, record, field path, a
 * masked value and a note.
 */
import {
  COUNTRY_CODES,
  CURRENCY_CODES,
  canonicalJson,
  formatPath,
  jsonType,
  maskValue,
  matchesFormat,
  type CodeRule,
  type Dataset,
  type EvidenceInput,
  type JsonValue,
  type RuleExecutionContext,
  type RuleResult,
  type Severity,
} from '@worldcheck/core';
import {
  Tally,
  parseIsoTimestamp,
  targetDatasets,
  anyToken,
  isBlank,
  leavesOf,
  nameTokens,
  topLevelFields,
  type NameMatcher,
} from '@worldcheck/core/extend';

/** Version shared by the rules in this release of the package. */
export const QUALITY_RULES_VERSION = '0.1.0';

export interface QualityOptions {
  /**
   * Share of records (0 to 1) that may lack a value in a field before
   * `quality.fields.missing-values` fails. Default 0.2.
   */
  missingValueThreshold?: number;
}

interface Meta {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  remediation: string;
}

function rule(meta: Meta, evaluate: (ctx: RuleExecutionContext) => RuleResult): CodeRule {
  return {
    ...meta,
    version: QUALITY_RULES_VERSION,
    domain: 'quality',
    status: 'approved',
    tags: ['quality'],
    evaluate,
  };
}

/** Result for generic rules: nothing to examine means the rule does not apply. */
function finish(tally: Tally, what: string, unit: string, nothing: string): RuleResult {
  if (tally.checked === 0) return { outcome: 'not_applicable', message: nothing };
  return tally.result(what, unit);
}

/** Runs `visit` over every dataset with a shared tally; `unknown` if there is no data. */
function overDatasets(
  ctx: RuleExecutionContext,
  visit: (ds: Dataset, tally: Tally) => void,
  done: (tally: Tally) => RuleResult,
): RuleResult {
  const datasets = targetDatasets(ctx, undefined);
  if (!Array.isArray(datasets)) return datasets as RuleResult;
  const tally = new Tally(ctx);
  for (const ds of datasets as readonly Dataset[]) visit(ds, tally);
  return done(tally);
}

const keyPath = (key: string): string => formatPath([{ kind: 'key', key }]);
const pct = (n: number, d: number): string => `${Math.round((n / d) * 1000) / 10}%`;

/**
 * A rule over fields whose names match `matcher`. `test` returns `true` for
 * a good value or a note describing the problem. Blank values are skipped.
 */
function fieldRule(
  meta: Meta,
  kind: string,
  matcher: NameMatcher,
  test: (value: JsonValue, ctx: RuleExecutionContext) => true | string | undefined,
): CodeRule {
  return rule(meta, (ctx) => {
    const patterns = new Set<string>();
    // The same few keys repeat in every record: decide each one once.
    const decided = new Map<string, boolean>();
    const matches = (key: string): boolean => {
      let ok = decided.get(key);
      if (ok === undefined) {
        ok = matcher(nameTokens(key), key);
        decided.set(key, ok);
      }
      return ok;
    };
    return overDatasets(
      ctx,
      (ds, tally) => {
        leavesOf(ds).forEach((leaves, record) => {
          for (const leaf of leaves) {
            if (leaf.key === '' || !matches(leaf.key)) continue;
            patterns.add(leaf.pattern);
            if (isBlank(leaf.value)) continue;
            const verdict = test(leaf.value, ctx);
            if (verdict === undefined) continue;
            if (verdict === true) tally.pass();
            else {
              tally.fail({
                dataset: ds.name,
                record,
                path: leaf.path,
                maskedValue: maskValue(leaf.value),
                note: verdict,
              });
            }
          }
        });
      },
      (tally) => {
        const list = [...patterns].sort();
        const shown =
          list.slice(0, 8).join(', ') + (list.length > 8 ? `, … (${list.length} fields)` : '');
        return finish(
          tally,
          `${meta.title.toLowerCase()} (${shown})`,
          'values',
          list.length === 0
            ? `No ${kind} fields were found.`
            : `The ${kind} fields have no values to check.`,
        );
      },
    );
  });
}

const without =
  (matcher: NameMatcher, ...excluded: string[]): NameMatcher =>
  (tokens, key) =>
    matcher(tokens, key) && !tokens.some((t) => excluded.includes(t));

const PLACEHOLDERS = new Set([
  'n/a',
  'null',
  'none',
  'nil',
  'undefined',
  '-',
  '--',
  '?',
  'tbd',
  'tba',
  'xxx',
  '#n/a',
  'nan',
  'not available',
  'no data',
]);
// Matching control characters is the purpose of this pattern.
const CONTROL =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/;
const DATE_LIKE =
  /^(\d{4}-\d{2}-\d{2})([T ](\d{2}):(\d{2})(:(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
const PHONE = /^\+?\d{6,15}$/;
const YEAR_MS = 365.25 * 86_400_000;

/** Epoch milliseconds of an ISO 8601 date or date-time (time zone optional), or null. */
function isoDateMs(value: string): number | null {
  const m = DATE_LIKE.exec(value);
  if (m === null) return null;
  const day = parseIsoTimestamp(m[1] as string);
  if (day === null) return null;
  if (m[2] !== undefined && (Number(m[3]) > 23 || Number(m[4]) > 59 || Number(m[6] ?? 0) > 60))
    return null;
  return day;
}

/** Builds the quality rules. */
/**
 * Names of a dataset's own identifier: `customer_id`, `customerid` and
 * `customer-id` in a dataset called `customers`. A field named after another
 * dataset (`customer_id` in `orders`) is a reference and may repeat.
 */
function ownIdNames(dataset: string): Set<string> {
  const base = dataset.toLowerCase();
  const singular = new Set([base]);
  if (base.endsWith('ies')) singular.add(`${base.slice(0, -3)}y`);
  if (base.endsWith('es')) singular.add(base.slice(0, -2));
  if (base.endsWith('s')) singular.add(base.slice(0, -1));
  const names = new Set<string>();
  for (const s of singular) {
    if (s === '') continue;
    for (const sep of ['_', '', '-']) names.add(`${s}${sep}id`);
  }
  return names;
}

export function qualityRules(options: QualityOptions = {}): CodeRule[] {
  const threshold = options.missingValueThreshold ?? 0.2;
  if (!(threshold >= 0 && threshold <= 1)) {
    throw new RangeError('missingValueThreshold must be between 0 and 1');
  }

  return [
    rule(
      {
        id: 'quality.input.parse-issues',
        title: 'Input was read without problems',
        description:
          'Reports problems the input adapter tolerated, such as ragged CSV rows or stray quotes.',
        severity: 'medium',
        remediation:
          "Fix the source file so every row has the header's number of fields and quotes are balanced.",
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            const issues = ds.source?.issues;
            if (issues === undefined) return;
            if (issues.length === 0) tally.pass();
            for (const issue of issues) {
              const e: EvidenceInput = {
                dataset: ds.name,
                note: `${issue.code}: ${issue.message}${issue.line === undefined ? '' : ` (line ${issue.line})`}`,
              };
              if (issue.record !== undefined) e.record = issue.record;
              tally.fail(e);
            }
          },
          (tally) =>
            tally.checked === 0
              ? {
                  outcome: 'not_applicable',
                  message: 'No dataset was read through an input adapter.',
                }
              : tally.failed > 0
                ? {
                    outcome: 'fail',
                    message:
                      tally.failed === 1
                        ? '1 input problem was found.'
                        : `${tally.failed} input problems were found.`,
                    evidence: tally.failures,
                  }
                : { outcome: 'pass', message: 'Input was read without problems.' },
        ),
    ),

    rule(
      {
        id: 'quality.dataset.not-empty',
        title: 'Datasets are not empty',
        description: 'Every supplied dataset contains at least one record.',
        severity: 'high',
        remediation: 'Check the export or query that produced the empty dataset.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            if (ds.records.length === 0) tally.fail({ dataset: ds.name, note: 'has no records' });
            else tally.pass();
          },
          (tally) => tally.result('datasets must contain records', 'datasets'),
        ),
    ),

    rule(
      {
        id: 'quality.fields.missing-values',
        title: 'Fields are mostly filled in',
        description: `Fails for a field when more than ${pct(threshold, 1)} of records have no value (missing, null or blank).`,
        severity: 'medium',
        remediation:
          'Fill in the missing values at the source, or mark the field as optional in your own rules.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            const n = ds.records.length;
            if (n === 0) return;
            for (const field of topLevelFields(ds)) {
              let blank = 0;
              let n303 = 0;
              for (const r of ds.records) {
                if ((++n303 & 4095) === 0) ctx.checkTime();
                if (isBlank(Object.prototype.hasOwnProperty.call(r, field) ? r[field] : undefined))
                  blank++;
              }
              if (blank === n) continue; // reported by quality.fields.empty
              if (blank / n > threshold) {
                tally.fail({
                  dataset: ds.name,
                  path: keyPath(field),
                  note: `${pct(blank, n)} of records have no value (${blank} of ${n})`,
                });
              } else tally.pass();
            }
          },
          (tally) =>
            finish(
              tally,
              `at most ${pct(threshold, 1)} of records may lack a value`,
              'fields',
              'No fields to check.',
            ),
        ),
    ),

    rule(
      {
        id: 'quality.fields.empty',
        title: 'No field is empty in every record',
        description:
          'A field with no value in any record is usually a broken export or an unused column.',
        severity: 'low',
        remediation: 'Remove the unused field or fix the export that should fill it.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            if (ds.records.length === 0) return;
            for (const field of topLevelFields(ds)) {
              const empty = ds.records.every((r) =>
                isBlank(Object.prototype.hasOwnProperty.call(r, field) ? r[field] : undefined),
              );
              if (empty)
                tally.fail({
                  dataset: ds.name,
                  path: keyPath(field),
                  note: 'no value in any record',
                });
              else tally.pass();
            }
          },
          (tally) =>
            finish(
              tally,
              'fields must have a value in at least one record',
              'fields',
              'No fields to check.',
            ),
        ),
    ),

    rule(
      {
        id: 'quality.records.duplicates',
        title: 'No exact duplicate records',
        description: 'Two records with identical content usually mean a double import.',
        severity: 'medium',
        remediation: 'Remove the duplicate records, or add a unique key to tell them apart.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            const seen = new Map<string, number>();
            ds.records.forEach((r, i) => {
              const key = canonicalJson(r);
              const first = seen.get(key);
              if (first === undefined) {
                seen.set(key, i);
                tally.pass();
              } else
                tally.fail({ dataset: ds.name, record: i, note: `identical to record ${first}` });
            });
          },
          (tally) =>
            finish(
              tally,
              'records must not be exact duplicates',
              'records',
              'No records to check.',
            ),
        ),
    ),

    rule(
      {
        id: 'quality.records.blank',
        title: 'No blank records',
        description: 'A record in which every field is missing, null or blank.',
        severity: 'medium',
        remediation: 'Remove blank rows from the source.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            leavesOf(ds).forEach((leaves, i) => {
              if (leaves.every((l) => isBlank(l.value))) {
                tally.fail({ dataset: ds.name, record: i, note: 'record has no values' });
              } else tally.pass();
            });
          },
          (tally) =>
            finish(
              tally,
              'records must contain at least one value',
              'records',
              'No records to check.',
            ),
        ),
    ),

    rule(
      {
        id: 'quality.fields.mixed-types',
        title: 'Each field holds one type of value',
        description: 'A field that holds, for example, numbers in some records and text in others.',
        severity: 'medium',
        remediation: 'Store every value of the field in the same type.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            const types = new Map<string, Map<string, number>>();
            let n438 = 0;
            for (const leaves of leavesOf(ds)) {
              if ((++n438 & 4095) === 0) ctx.checkTime();
              for (const leaf of leaves) {
                if (leaf.value === null) continue;
                const t = jsonType(leaf.value);
                const counts = types.get(leaf.pattern) ?? new Map<string, number>();
                counts.set(t, (counts.get(t) ?? 0) + 1);
                types.set(leaf.pattern, counts);
              }
            }
            for (const [pattern, counts] of types) {
              if (counts.size <= 1) {
                tally.pass();
                continue;
              }
              const summary = [...counts]
                .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
                .map(([t, n]) => `${t} in ${n}`)
                .join(', ');
              tally.fail({ dataset: ds.name, path: pattern, note: `mixed types: ${summary}` });
            }
          },
          (tally) =>
            finish(tally, 'each field must hold one type', 'fields', 'No fields to check.'),
        ),
    ),

    fieldRule(
      {
        id: 'quality.values.surrounding-whitespace',
        title: 'Text has no leading or trailing spaces',
        description: 'Spaces around text make equal values compare as different.',
        severity: 'low',
        remediation: 'Trim the values at the source.',
      },
      'text',
      () => true,
      (v) =>
        typeof v !== 'string'
          ? undefined
          : v === v.trim()
            ? true
            : 'leading or trailing whitespace',
    ),

    fieldRule(
      {
        id: 'quality.values.control-characters',
        title: 'Text has no control or invisible characters',
        description: 'Control characters, zero-width characters and direction overrides in text.',
        severity: 'medium',
        remediation: 'Remove the hidden characters; they can break processing and hide content.',
      },
      'text',
      () => true,
      (v) =>
        typeof v !== 'string'
          ? undefined
          : CONTROL.test(v)
            ? 'contains control or invisible characters'
            : true,
    ),

    rule(
      {
        id: 'quality.values.placeholders',
        title: 'No placeholder values',
        description:
          'Values such as "N/A", "null", "-" or "TBD" stored instead of a real value or an empty one.',
        severity: 'low',
        remediation: 'Replace placeholders with empty values, so they are counted as missing.',
      },
      (ctx) =>
        overDatasets(
          ctx,
          (ds, tally) => {
            leavesOf(ds).forEach((leaves, record) => {
              for (const leaf of leaves) {
                if (typeof leaf.value !== 'string' || isBlank(leaf.value)) continue;
                const canonical = leaf.value.trim().toLowerCase();
                if (PLACEHOLDERS.has(canonical)) {
                  tally.fail({
                    dataset: ds.name,
                    record,
                    path: leaf.path,
                    maskedValue: canonical,
                    note: 'placeholder value',
                  });
                } else tally.pass();
              }
            });
          },
          (tally) =>
            finish(tally, 'text must not be a placeholder', 'values', 'No text values to check.'),
        ),
    ),

    rule(
      {
        id: 'quality.ids.unique',
        title: 'Identifiers are unique',
        description:
          'Top-level fields named id, _id, uuid or guid, or named after the dataset (customer_id in customers), must not repeat within a dataset.',
        severity: 'high',
        remediation: 'Give every record its own identifier.',
      },
      (ctx) => {
        let found = false;
        return overDatasets(
          ctx,
          (ds, tally) => {
            const own = ownIdNames(ds.name);
            for (const field of topLevelFields(ds)) {
              const lower = field.toLowerCase();
              if (!['id', '_id', 'uuid', 'guid'].includes(lower) && !own.has(lower)) continue;
              found = true;
              const seen = new Map<string, number>();
              ds.records.forEach((r, i) => {
                if ((i & 4095) === 0) ctx.checkTime();
                const v = Object.prototype.hasOwnProperty.call(r, field) ? r[field] : undefined;
                if (isBlank(v)) return;
                const key = canonicalJson(v);
                const first = seen.get(key);
                if (first === undefined) {
                  seen.set(key, i);
                  tally.pass();
                } else {
                  tally.fail({
                    dataset: ds.name,
                    record: i,
                    path: keyPath(field),
                    maskedValue: maskValue(v),
                    note: `same value as record ${first}`,
                  });
                }
              });
            }
          },
          (tally) =>
            finish(
              tally,
              'identifiers must be unique',
              'records',
              found
                ? 'The identifier fields have no values.'
                : 'No identifier field (id, _id, uuid, guid) was found.',
            ),
        );
      },
    ),

    fieldRule(
      {
        id: 'quality.email.format',
        title: 'Email addresses are well formed',
        description: 'Values of fields named like "email" look like email addresses.',
        severity: 'medium',
        remediation: 'Correct or remove the malformed addresses.',
      },
      'email',
      anyToken('email', 'mail'),
      (v) =>
        typeof v !== 'string'
          ? 'expected text'
          : matchesFormat('email', v.trim())
            ? true
            : 'not a valid email address',
    ),

    fieldRule(
      {
        id: 'quality.dates.format',
        title: 'Dates use ISO 8601',
        description:
          'Values of date fields (date, dob, timestamp, created_at, …) are ISO 8601 dates such as 2024-03-01. ' +
          'Forms like 03/01/2024 are ambiguous between countries.',
        severity: 'low',
        remediation: 'Store dates as YYYY-MM-DD, or as date-times with a time zone offset.',
      },
      'date',
      (tokens) =>
        tokens.some((t) => ['date', 'dob', 'birthday', 'birthdate', 'timestamp'].includes(t)) ||
        (tokens.length > 1 && ['at', 'on'].includes(tokens[tokens.length - 1] as string)),
      (v) => {
        if (typeof v === 'number') return 'a number, not an ISO 8601 date';
        if (typeof v !== 'string') return 'expected text';
        return isoDateMs(v.trim()) === null ? 'not an ISO 8601 date' : true;
      },
    ),

    fieldRule(
      {
        id: 'quality.dates.plausible-birth-dates',
        title: 'Birth dates are plausible',
        description:
          'Birth dates are not in the future and not more than 130 years before the run date.',
        severity: 'medium',
        remediation: 'Correct the birth dates; check for swapped day and month or default values.',
      },
      'birth date',
      anyToken('birth', 'dob', 'birthday', 'birthdate', 'born'),
      (v, ctx) => {
        const ms = typeof v === 'string' ? isoDateMs(v.trim()) : null;
        if (ms === null) return undefined; // reported by quality.dates.format
        const asOf = parseIsoTimestamp(ctx.asOf) as number;
        if (ms > asOf) return 'in the future';
        if (ms < asOf - 130 * YEAR_MS) return 'more than 130 years ago';
        return true;
      },
    ),

    fieldRule(
      {
        id: 'quality.phone.format',
        title: 'Phone numbers are plausible',
        description:
          'Values of phone fields have 6 to 15 digits, optionally with a leading + and separators.',
        severity: 'low',
        remediation: 'Store phone numbers as text in E.164 form, for example +213555123456.',
      },
      'phone',
      anyToken('phone', 'telephone', 'tel', 'mobile', 'cell', 'cellphone', 'fax', 'msisdn'),
      (v) => {
        if (typeof v === 'number') return 'stored as a number; leading zeros and + are lost';
        if (typeof v !== 'string') return 'expected text';
        return PHONE.test(v.replace(/[\s().-]/g, '')) ? true : 'not a plausible phone number';
      },
    ),

    fieldRule(
      {
        id: 'quality.country.codes',
        title: 'Country codes are ISO 3166-1 alpha-2',
        description: 'Values of country fields are two-letter ISO codes such as DZ or FR.',
        severity: 'low',
        remediation: 'Use upper-case ISO 3166-1 alpha-2 codes.',
      },
      'country',
      without(anyToken('country'), 'name', 'label', 'title'),
      (v) => {
        if (typeof v !== 'string') return 'expected text';
        const s = v.trim();
        if (COUNTRY_CODES.has(s)) return true;
        return COUNTRY_CODES.has(s.toUpperCase())
          ? 'lower-case country code'
          : 'not an ISO 3166-1 alpha-2 code';
      },
    ),

    fieldRule(
      {
        id: 'quality.currency.codes',
        title: 'Currency codes are ISO 4217',
        description: 'Values of currency fields are three-letter ISO codes such as EUR or DZD.',
        severity: 'low',
        remediation: 'Use upper-case ISO 4217 codes.',
      },
      'currency',
      without(anyToken('currency', 'ccy'), 'name', 'symbol', 'label'),
      (v) => {
        if (typeof v !== 'string') return 'expected text';
        const s = v.trim();
        if (CURRENCY_CODES.has(s)) return true;
        return CURRENCY_CODES.has(s.toUpperCase())
          ? 'lower-case currency code'
          : 'not an ISO 4217 code';
      },
    ),

    fieldRule(
      {
        id: 'quality.url.format',
        title: 'Web addresses are well formed',
        description: 'Values of url, website and homepage fields are http or https URLs.',
        severity: 'low',
        remediation: 'Store full URLs including https://.',
      },
      'URL',
      anyToken('url', 'website', 'homepage', 'uri', 'link'),
      (v) =>
        typeof v !== 'string'
          ? 'expected text'
          : matchesFormat('url', v.trim())
            ? true
            : 'not an http(s) URL',
    ),

    fieldRule(
      {
        id: 'quality.amounts.numeric',
        title: 'Amounts and counts are plain numbers',
        description:
          'Values of amount, price, total, quantity, age and similar fields are numbers, without currency signs, ' +
          'thousands separators or decimal commas.',
        severity: 'medium',
        remediation: 'Store amounts as plain numbers and keep the currency in its own field.',
      },
      'amount',
      without(
        (tokens, key) =>
          anyToken(
            'amount',
            'price',
            'total',
            'subtotal',
            'quantity',
            'qty',
            'cost',
            'balance',
            'tax',
            'fee',
            'salary',
            'age',
            'count',
            'revenue',
            'spend',
          )(tokens, key) ||
          // "value" alone is too generic; "order_value" or "lifetimeValue" are amounts.
          (tokens.length > 1 && tokens[tokens.length - 1] === 'value'),
        'currency',
        'type',
        'code',
        'unit',
        'id',
        'date',
      ),
      (v) => {
        if (typeof v === 'number') return true;
        if (typeof v !== 'string') return 'not a number';
        return PLAIN_NUMBER.test(v.trim()) ? true : 'not a plain number';
      },
    ),
  ];
}

/** Ids of the quality rules, sorted. */
export const QUALITY_RULE_IDS: readonly string[] = Object.freeze(
  qualityRules()
    .map((r) => r.id)
    .sort(),
);
