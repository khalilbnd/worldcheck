/**
 * Privacy rules: technical checks on detected personal data.
 *
 * These rules report what the data shows and whether the organization has
 * recorded the facts a reviewer needs. They do not decide whether processing
 * is lawful. When a needed fact is missing the result is `unknown`, never
 * `pass`.
 *
 * Facts read (all optional; a rule that needs one and lacks it is `unknown`):
 * - `privacy.declaredFields`: list of declared personal data fields, as
 *   `dataset.path` or `path` (for every dataset).
 * - `privacy.specialCategoryBasis`: the recorded basis for processing
 *   special-category data (any non-empty text).
 * - `privacy.governmentIdBasis`: the recorded reason for holding government
 *   identifiers (any non-empty text).
 * - `privacy.retentionDays`: how long records may be kept, in days.
 */
import {
  compareStrings,
  resolveSelector,
  parseSelector,
  type CodeRule,
  type Dataset,
  type EvidenceInput,
  type JsonValue,
  type RuleExecutionContext,
  type RuleResult,
  type Severity,
} from '@worldcheck/core';
import { isBlank, leavesOf, nameTokens, parseIsoTimestamp } from '@worldcheck/core/extend';
import {
  PII_CATEGORIES,
  detectCached,
  looksLikeCardNumber,
  type DetectionOptions,
  type DetectionResult,
  type FieldDetection,
} from './detect.js';
import { maskFor } from './mask.js';

export const PRIVACY_RULES_VERSION = '0.1.0';

export interface PrivacyOptions {
  /** Passed to detection: threshold, sample size, free-text scanning, extra categories. */
  detection?: DetectionOptions;
}

const DAY_MS = 86_400_000;

interface RuleSpec {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  remediation: string;
  run: (ctx: RuleExecutionContext, detect: (ds: Dataset) => DetectionResult) => RuleResult;
}

const labelOf = (category: string): string =>
  PII_CATEGORIES.find((c) => c.id === category)?.label ?? category;

function fieldEvidence(f: FieldDetection, note: string): EvidenceInput {
  const top = f.categories[0];
  return {
    dataset: f.dataset,
    path: f.path,
    note,
    ...(top === undefined ? {} : { category: `pii.${top.category}`, confidence: top.confidence }),
  };
}

const allFields = (ctx: RuleExecutionContext, detect: (ds: Dataset) => DetectionResult) =>
  ctx.datasets.flatMap((ds) => detect(ds).fields);

function noData(ctx: RuleExecutionContext): RuleResult | undefined {
  return ctx.datasets.length === 0
    ? { outcome: 'unknown', message: 'No data was supplied.' }
    : undefined;
}

function textFact(ctx: RuleExecutionContext, key: string): string | RuleResult {
  const value = ctx.requireFact(key);
  if (typeof value !== 'string' || value.trim() === '') {
    return {
      outcome: 'unknown',
      message: `Fact ${key} must be non-empty text.`,
      missingFacts: [key],
    };
  }
  return value;
}

const SPECS: RuleSpec[] = [
  {
    id: 'privacy.inventory.declared',
    title: 'Detected personal data fields are declared',
    description:
      'Every field detected as personal data appears in the declared field list (fact privacy.declaredFields).',
    severity: 'medium',
    remediation:
      'Add the fields to your record of personal data (privacy.declaredFields), or stop collecting them.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const fields = allFields(ctx, detect);
      if (fields.length === 0) {
        return { outcome: 'not_applicable', message: 'No personal data fields were detected.' };
      }
      const declared = ctx.requireFact('privacy.declaredFields');
      if (!Array.isArray(declared) || !declared.every((d) => typeof d === 'string')) {
        return {
          outcome: 'unknown',
          message: 'Fact privacy.declaredFields must be a list of field paths.',
          missingFacts: ['privacy.declaredFields'],
        };
      }
      const set = new Set(declared);
      const undeclared = fields.filter(
        (f) => !set.has(f.path) && !set.has(`${f.dataset}.${f.path}`),
      );
      if (undeclared.length > 0) {
        return {
          outcome: 'fail',
          message: `${undeclared.length} of ${fields.length} detected personal data fields are not declared.`,
          evidence: undeclared.map((f) => fieldEvidence(f, 'not in privacy.declaredFields')),
        };
      }
      return {
        outcome: 'pass',
        message: `All ${fields.length} detected personal data fields are declared.`,
      };
    },
  },
  {
    id: 'privacy.special-category.basis',
    title: 'A basis is recorded for special-category data',
    description:
      'When fields look like special-category data (health, beliefs, ethnicity and similar), a processing basis is recorded (fact privacy.specialCategoryBasis).',
    severity: 'high',
    remediation:
      'Record the basis for processing this data (privacy.specialCategoryBasis) after review, or remove the fields.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const special = allFields(ctx, detect).filter((f) => f.classification === 'special-category');
      if (special.length === 0) {
        return { outcome: 'not_applicable', message: 'No special-category fields were detected.' };
      }
      const evidence = special.map((f) =>
        fieldEvidence(f, `looks like ${labelOf(f.categories[0]?.category ?? '')}`),
      );
      const basis = textFact(ctx, 'privacy.specialCategoryBasis');
      if (typeof basis !== 'string') return { ...basis, evidence };
      return {
        outcome: 'pass',
        message: `${special.length} special-category fields were detected and a basis is recorded. Whether the basis is valid needs human review.`,
        evidence,
      };
    },
  },
  {
    id: 'privacy.government-ids.basis',
    title: 'A reason is recorded for holding government identifiers',
    description:
      'When fields look like passport, national ID, tax or social security numbers, a reason for holding them is recorded (fact privacy.governmentIdBasis).',
    severity: 'high',
    remediation:
      'Record why the identifiers are needed (privacy.governmentIdBasis), or remove or pseudonymize them.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const ids = allFields(ctx, detect).filter((f) =>
        f.categories.some((c) => c.category === 'national-id'),
      );
      if (ids.length === 0) {
        return {
          outcome: 'not_applicable',
          message: 'No government identifier fields were detected.',
        };
      }
      const evidence = ids.map((f) => fieldEvidence(f, 'looks like a government identifier'));
      const basis = textFact(ctx, 'privacy.governmentIdBasis');
      if (typeof basis !== 'string') return { ...basis, evidence };
      return {
        outcome: 'pass',
        message: `${ids.length} government identifier fields were detected and a reason is recorded.`,
        evidence,
      };
    },
  },
  {
    id: 'privacy.free-text.personal-data',
    title: 'Free-text fields contain no personal data',
    description:
      'Notes, comments and other free text are searched for email addresses, phone numbers, card numbers and IBANs.',
    severity: 'medium',
    remediation:
      'Remove personal data from free text, or treat these fields as personal data in your inventory.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const found = ctx.datasets.flatMap((ds) => detect(ds).embedded);
      if (found.length === 0) {
        return {
          outcome: 'pass',
          message:
            'No email addresses, phone numbers, card numbers or IBANs were found in free text.',
        };
      }
      return {
        outcome: 'fail',
        message:
          found.length === 1
            ? '1 piece of personal data was found in free text.'
            : `${found.length} pieces of personal data were found in free text.`,
        evidence: found.map((e) => ({
          dataset: e.dataset,
          record: e.record,
          path: e.path,
          maskedValue: maskFor(e.category, e.text),
          note: `${labelOf(e.category)} in free text`,
          category: `pii.${e.category}`,
        })),
      };
    },
  },
  {
    id: 'privacy.payment-cards.unmasked',
    title: 'No full payment card numbers are stored',
    description:
      'Values with 13 to 19 digits and a valid Luhn check digit, in card fields or free text, are reported as full card numbers.',
    severity: 'high',
    remediation:
      'Do not store full card numbers; keep a payment provider token or the last four digits instead.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const evidence: EvidenceInput[] = [];
      let fieldsChecked = 0;
      for (const ds of ctx.datasets) {
        const result = detect(ds);
        for (const f of result.fields) {
          const card = f.categories.find((c) => c.category === 'payment-card');
          if (card === undefined) continue;
          fieldsChecked++;
          const segments = parseSelector(f.path);
          ds.records.forEach((record, index) => {
            if ((index & 4095) === 0) ctx.checkTime();
            for (const m of resolveSelector(record, segments)) {
              if (typeof m.value !== 'string' && typeof m.value !== 'number') continue;
              if (!looksLikeCardNumber(String(m.value))) continue;
              evidence.push({
                dataset: ds.name,
                record: index,
                path: m.path,
                maskedValue: maskFor('payment-card', m.value),
                note: 'full card number',
                category: 'pii.payment-card',
                confidence: card.confidence,
              });
            }
          });
        }
        for (const e of result.embedded) {
          if (e.category !== 'payment-card') continue;
          evidence.push({
            dataset: e.dataset,
            record: e.record,
            path: e.path,
            maskedValue: maskFor('payment-card', e.text),
            note: 'full card number in free text',
            category: 'pii.payment-card',
          });
        }
      }
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message:
            evidence.length === 1
              ? '1 full payment card number was found.'
              : `${evidence.length} full payment card numbers were found.`,
          evidence,
        };
      }
      if (fieldsChecked === 0) {
        return { outcome: 'not_applicable', message: 'No payment card fields were detected.' };
      }
      return { outcome: 'pass', message: 'Card fields hold no full card numbers.' };
    },
  },
  {
    id: 'privacy.retention.period',
    title: 'Personal data is not kept longer than the retention period',
    description:
      'In datasets with personal data, records whose latest date (last activity, update, creation or similar) is older than privacy.retentionDays before the run date are reported.',
    severity: 'medium',
    remediation: 'Delete or anonymize records past the retention period, or review the period.',
    run(ctx, detect) {
      const missing = noData(ctx);
      if (missing !== undefined) return missing;
      const personal = ctx.datasets.filter((ds) => {
        const r = detect(ds);
        return r.fields.length > 0 || r.embedded.length > 0;
      });
      const dated = personal
        .map((ds) => ({ ds, field: activityField(ds) }))
        .filter((x): x is { ds: Dataset; field: string } => x.field !== undefined);
      if (dated.length === 0) {
        return {
          outcome: 'not_applicable',
          message: 'No dataset with personal data has a date field to measure retention by.',
        };
      }
      const days = ctx.requireFact('privacy.retentionDays');
      if (typeof days !== 'number' || !(days > 0)) {
        return {
          outcome: 'unknown',
          message: 'Fact privacy.retentionDays must be a positive number of days.',
          missingFacts: ['privacy.retentionDays'],
        };
      }
      const asOf = parseIsoTimestamp(ctx.asOf) ?? 0;
      const limit = asOf - days * DAY_MS;
      let checked = 0;
      let undated = 0;
      const evidence: EvidenceInput[] = [];
      for (const { ds, field } of dated) {
        const segments = parseSelector(field);
        ds.records.forEach((record, index) => {
          if ((index & 4095) === 0) ctx.checkTime();
          const value = resolveSelector(record, segments)[0]?.value;
          const ms = typeof value === 'string' ? parseIsoTimestamp(value.trim()) : null;
          if (ms === null) {
            undated++;
            return;
          }
          checked++;
          if (ms < limit) {
            evidence.push({
              dataset: ds.name,
              record: index,
              path: field,
              note: `older than ${days} days`,
              category: 'privacy.retention',
            });
          }
        });
      }
      if (evidence.length > 0) {
        return {
          outcome: 'fail',
          message: `${evidence.length} of ${checked} records are older than the ${days}-day retention period.`,
          evidence,
        };
      }
      if (checked === 0) {
        return { outcome: 'unknown', message: 'No record had a readable date to check.' };
      }
      const note = undated > 0 ? ` ${undated} records had no readable date.` : '';
      return {
        outcome: undated > 0 ? 'unknown' : 'pass',
        message: `All ${checked} dated records are within the ${days}-day retention period.${note}`,
      };
    },
  },
];

/** Preference order for the date that measures how long a record has been kept. */
const ACTIVITY_WORDS: readonly string[][] = [
  ['last', 'activity'],
  ['last', 'login'],
  ['last', 'seen'],
  ['last', 'order'],
  ['updated'],
  ['modified'],
  ['closed'],
  ['created'],
  ['signup'],
  ['registered'],
  ['joined'],
];

/** The top-level date field used for retention, if any. */
function activityField(ds: Dataset): string | undefined {
  const fields = new Map<string, JsonValue[]>();
  for (const leaves of leavesOf(ds).slice(0, 200)) {
    for (const leaf of leaves) {
      if (leaf.path !== leaf.pattern || leaf.path.includes('.') || leaf.path.includes('['))
        continue;
      if (isBlank(leaf.value)) continue;
      const list = fields.get(leaf.path) ?? [];
      list.push(leaf.value);
      fields.set(leaf.path, list);
    }
  }
  for (const words of ACTIVITY_WORDS) {
    const candidates = [...fields.keys()]
      .filter((key) => {
        const tokens = nameTokens(key);
        return words.every((w) => tokens.includes(w)) && !tokens.includes('birth');
      })
      .sort(compareStrings);
    for (const key of candidates) {
      const values = fields.get(key) ?? [];
      const dates = values.filter(
        (v) => typeof v === 'string' && parseIsoTimestamp(v.trim()) !== null,
      ).length;
      if (dates > 0 && dates / values.length >= 0.5) return key;
    }
  }
  return undefined;
}

/** The privacy rules. */
export function privacyRules(options: PrivacyOptions = {}): CodeRule[] {
  const detect = (ds: Dataset): DetectionResult => detectCached(ds, options.detection);
  return SPECS.map((spec): CodeRule => ({
    id: spec.id,
    version: PRIVACY_RULES_VERSION,
    domain: 'privacy',
    title: spec.title,
    description: spec.description,
    severity: spec.severity,
    status: 'approved',
    tags: ['privacy'],
    remediation: spec.remediation,
    evaluate: (ctx) => spec.run(ctx, detect),
  }));
}

export const PRIVACY_RULE_IDS: readonly string[] = SPECS.map((s) => s.id).sort(compareStrings);
