/**
 * The `json-schema` check type: every record must validate against a JSON
 * Schema (draft 4, 7, 2019-09 or 2020-12).
 *
 * Validation uses @cfworker/json-schema, an interpreter: schemas are never
 * compiled to code, so there is no eval or `new Function`. Before use, every
 * `pattern` and `patternProperties` key in the schema must pass the safe-regex
 * screen, and only local references (`#...`) are allowed, so no schema can
 * trigger a network fetch.
 *
 * Evidence carries the record, the path of the failing value, its masked
 * value and the failing keyword. Validator messages are not used, because
 * some of them quote the instance value.
 */
import { Validator, type OutputUnit, type Schema } from '@cfworker/json-schema';
import {
  checkPatternSafety,
  formatPath,
  maskValue,
  resolveSelector,
  type Dataset,
  type EvidenceInput,
  type JsonValue,
  type PathSegment,
  type RuleResult,
} from '@worldcheck/core';
import { Params, Tally, defineCheck, targetDatasets } from '@worldcheck/core/extend';

const DRAFTS = ['4', '7', '2019-09', '2020-12'] as const;
type Draft = (typeof DRAFTS)[number];

/** Errors that only wrap other errors; the leaf errors say what is wrong. */
const WRAPPER_KEYWORDS = new Set([
  'properties',
  'patternProperties',
  'items',
  'prefixItems',
  'additionalItems',
  'allOf',
  '$ref',
  '$dynamicRef',
  '$recursiveRef',
  'dependentSchemas',
  'unevaluatedProperties',
  'unevaluatedItems',
  'contains',
  'if',
  'then',
  'else',
  'propertyNames',
]);
const MAX_ERRORS_PER_RECORD = 10;

/** Returns problems with a schema: unsafe patterns and non-local references. */
export function screenSchema(schema: unknown): string[] {
  const problems: string[] = [];
  const visit = (node: unknown, at: string): void => {
    if (Array.isArray(node)) {
      node.forEach((n, i) => {
        visit(n, `${at}/${i}`);
      });
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const here = `${at}/${key}`;
      if (key === 'pattern' && typeof value === 'string') {
        const reason = checkPatternSafety(value);
        if (reason !== undefined) problems.push(`unsafe pattern at ${here}: ${reason}`);
      }
      if (key === 'patternProperties' && typeof value === 'object' && value !== null) {
        for (const p of Object.keys(value)) {
          const reason = checkPatternSafety(p);
          if (reason !== undefined) problems.push(`unsafe pattern at ${here}: ${reason}`);
        }
      }
      if (
        (key === '$ref' || key === '$dynamicRef' || key === '$recursiveRef') &&
        typeof value === 'string' &&
        !value.startsWith('#')
      ) {
        problems.push(`only local references ("#...") are allowed; found ${key} at ${at}`);
      }
      visit(value, here);
    }
  };
  visit(schema, '#');
  return problems;
}

/** Converts a JSON Pointer instance location (`#/a/0/b`) into path segments. */
function pointerToSegments(pointer: string, root: JsonValue): PathSegment[] {
  const tokens = pointer.replace(/^#/, '').split('/').slice(1);
  const segments: PathSegment[] = [];
  let current: JsonValue | undefined = root;
  for (const raw of tokens) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(current) && /^(0|[1-9]\d*)$/.test(token)) {
      segments.push({ kind: 'index', index: Number(token) });
    } else segments.push({ kind: 'key', key: token });
    current = resolveSelector(current ?? null, segments.slice(-1))[0]?.value;
  }
  return segments;
}

function leafErrors(errors: readonly OutputUnit[]): OutputUnit[] {
  const leaves = errors.filter((e) => !WRAPPER_KEYWORDS.has(e.keyword));
  return leaves.length > 0 ? leaves : [...errors];
}

/** `json-schema`: each record validates against `schema`. */
export const jsonSchemaCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['schema', 'draft']);
    const schema = p.raw('schema');
    const draft = p.raw('draft') ?? '2020-12';
    if (
      typeof schema !== 'boolean' &&
      (typeof schema !== 'object' || schema === null || Array.isArray(schema))
    ) {
      p.problem('"schema" must be a JSON Schema object');
    } else for (const problem of screenSchema(schema)) p.problem(problem);
    if (typeof draft !== 'string' || !(DRAFTS as readonly string[]).includes(draft)) {
      p.problem(`"draft" must be one of ${DRAFTS.join(', ')}`);
    }
    let validator: Validator | undefined;
    try {
      // The validator annotates the schema object, so it gets its own mutable copy
      // (rule parameters are frozen). The copy is plain JSON already screened above.
      const copy = JSON.parse(JSON.stringify(schema)) as Schema;
      validator = new Validator(copy, draft as Draft, false);
    } catch (error) {
      p.problem(`schema could not be loaded: ${(error as Error).message}`);
    }
    p.done();
    return { dataset: p.dataset, validator: validator as Validator };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (!Array.isArray(datasets)) return datasets as RuleResult;
    const tally = new Tally(ctx);
    for (const ds of datasets as readonly Dataset[]) {
      ds.records.forEach((record, index) => {
        let result;
        try {
          result = params.validator.validate(record);
        } catch {
          tally.unsure({ dataset: ds.name, record: index, note: 'schema could not be applied' });
          return;
        }
        if (result.valid) {
          tally.pass();
          return;
        }
        const evidence: EvidenceInput[] = leafErrors(result.errors)
          .slice(0, MAX_ERRORS_PER_RECORD)
          .map((e) => {
            const segments = pointerToSegments(e.instanceLocation, record);
            const value = resolveSelector(record, segments)[0]?.value;
            const path = formatPath(segments);
            return {
              dataset: ds.name,
              record: index,
              ...(path === '' ? {} : { path }),
              ...(value === undefined || segments.length === 0
                ? {}
                : { maskedValue: maskValue(value) }),
              note: `fails "${e.keyword}" (${e.keywordLocation})`,
            };
          });
        tally.fail(evidence[0] as EvidenceInput);
        for (const e of evidence.slice(1)) if (tally.failures.length < 500) tally.failures.push(e);
      });
    }
    return tally.result('records must match the JSON Schema', 'records');
  },
});
