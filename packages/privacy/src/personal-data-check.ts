/**
 * `personal-data` check type: a fact condition that applies only when
 * matching personal data is detected.
 *
 *     {
 *       "type": "personal-data",
 *       "categories": ["special."],
 *       "then": { "fact": "privacy.specialCategoryBasis", "nonEmpty": true }
 *     }
 *
 * - `categories`: category ids, or prefixes ending in "." (`special.`).
 * - `sensitivity`: minimum sensitivity (`personal`, `sensitive`, `special-category`).
 * - `dataset`: limit to one dataset.
 * - `then` (required): the condition that must hold when data is detected.
 * - `when` (optional): a further fact condition for the rule to apply.
 *
 * No matching data gives `not_applicable`; a missing fact gives `unknown`.
 * Evidence lists the detected fields with category and confidence.
 */
import { type Dataset, type EvidenceInput, type RuleResult } from '@worldcheck/core';
import {
  conditionalFactResult,
  defineCheck,
  Params,
  readFactCondition,
  targetDatasets,
  type FactCondition,
} from '@worldcheck/core/extend';
import {
  CLASSIFICATION_ORDER,
  detectCached,
  type DetectionOptions,
  type Sensitivity,
} from './detect.js';

const SENSITIVITIES: readonly Sensitivity[] = ['personal', 'sensitive', 'special-category'];

export function personalDataCheck(options: DetectionOptions = {}) {
  return defineCheck({
    prepare(check) {
      const p = new Params(check, ['categories', 'sensitivity', 'then', 'when']);
      const rawCategories = p.raw('categories');
      let categories: string[] | undefined;
      if (rawCategories !== undefined) {
        if (
          !Array.isArray(rawCategories) ||
          rawCategories.length === 0 ||
          !rawCategories.every((c) => typeof c === 'string' && c !== '')
        ) {
          p.problem('"categories" must be a non-empty list of category ids or prefixes');
        } else categories = rawCategories as string[];
      }
      const sensitivity = p.raw('sensitivity');
      if (sensitivity !== undefined && !SENSITIVITIES.includes(sensitivity as Sensitivity)) {
        p.problem(`"sensitivity" must be one of ${SENSITIVITIES.join(', ')}`);
      }
      const rawThen = p.raw('then');
      const then =
        rawThen === undefined
          ? (p.problem('"then" is required'), undefined)
          : readFactCondition(p, rawThen, 'then');
      const rawWhen = p.raw('when');
      const when = rawWhen === undefined ? undefined : readFactCondition(p, rawWhen, 'when');
      p.done();
      return {
        dataset: p.dataset,
        categories,
        minLevel:
          sensitivity === undefined ? 0 : CLASSIFICATION_ORDER.indexOf(sensitivity as Sensitivity),
        then: then as FactCondition,
        when,
      };
    },
    run(params, ctx) {
      const target = targetDatasets(ctx, params.dataset);
      if (!Array.isArray(target)) return target as RuleResult;
      const datasets = target as readonly Dataset[];
      const matches = (category: string, sensitivity: Sensitivity): boolean =>
        CLASSIFICATION_ORDER.indexOf(sensitivity) >= params.minLevel &&
        (params.categories === undefined ||
          params.categories.some((c) =>
            c.endsWith('.') ? category.startsWith(c) : category === c,
          ));
      const evidence: EvidenceInput[] = [];
      for (const ds of datasets) {
        const detection = detectCached(ds, options);
        for (const f of detection.fields) {
          const hit = f.categories.find((c) => matches(c.category, c.sensitivity));
          if (hit === undefined) continue;
          evidence.push({
            dataset: f.dataset,
            path: f.path,
            note: 'detected',
            category: `pii.${hit.category}`,
            confidence: hit.confidence,
          });
        }
      }
      if (evidence.length === 0) {
        return {
          outcome: 'not_applicable',
          message: `No matching personal data was detected${params.categories === undefined ? '' : ` (${params.categories.join(', ')})`}.`,
        };
      }
      const result = conditionalFactResult(ctx, params.then, params.when);
      const fields = `${evidence.length} matching field${evidence.length === 1 ? '' : 's'} detected`;
      return { ...result, message: `${fields}. ${result.message ?? ''}`.trim(), evidence };
    },
  });
}
