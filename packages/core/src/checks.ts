/**
 * Built-in declarative check types.
 *
 * Each check validates its parameters once (the result is cached per rule)
 * and then runs over the records of the target datasets. Common parameter:
 * `dataset` (name of the dataset to check; default: every dataset).
 *
 * Shared semantics:
 * - A named dataset that was not supplied, or no data at all, gives `unknown`.
 * - A check that found no values to examine gives `unknown`, never `pass`.
 * - Except for `required` and `type`, missing and `null` values are skipped;
 *   use `required` to demand presence.
 * - Evidence carries dataset, record index, field path and a masked value.
 */
import { canonicalJson } from './canonical-json.js';
import { CHECKSUM_ALGORITHMS, checksumValid, isChecksumAlgorithm } from './checksums.js';
import { InvalidCheckError } from './errors.js';
import { compileExpression, parseIsoTimestamp, type CompiledExpression } from './expression.js';
import { FORMAT_NAMES, isFormatName, matchesFormat, type FormatName } from './formats.js';
import { jsonType, maskValue } from './mask.js';
import { parseSelector, resolveSelector, type PathSegment } from './paths.js';
import { compileSafeRegex, safeTest } from './safe-regex.js';
import type {
  CheckHandler,
  Dataset,
  DeclarativeCheck,
  EvidenceInput,
  JsonValue,
  RuleExecutionContext,
  RuleResult,
} from './types.js';

/** How a check type prepares its parameters and runs. */
export interface CheckDefinition<P> {
  /** Validates parameters; throws `InvalidCheckError` listing every problem. */
  prepare(check: Readonly<DeclarativeCheck>): P;
  run(params: P, ctx: RuleExecutionContext): RuleResult | Promise<RuleResult>;
}

/**
 * Turns a check definition into a handler. Prepared parameters are cached
 * per check object (rules are frozen, so the cache is always valid).
 */
export function defineCheck<P>(definition: CheckDefinition<P>): CheckHandler & {
  validate(check: Readonly<DeclarativeCheck>): string[];
} {
  const cache = new WeakMap<object, P>();
  const prepare = (check: Readonly<DeclarativeCheck>): P => {
    let p = cache.get(check);
    if (p === undefined) {
      p = definition.prepare(check);
      cache.set(check, p);
    }
    return p;
  };
  const handler = (check: Readonly<DeclarativeCheck>, ctx: RuleExecutionContext) =>
    definition.run(prepare(check), ctx);
  return Object.assign(handler, {
    validate(check: Readonly<DeclarativeCheck>): string[] {
      try {
        prepare(check);
        return [];
      } catch (error) {
        if (error instanceof InvalidCheckError) return [...error.problems];
        throw error;
      }
    },
  });
}

/* ------------------------------------------------------------------ */
/* Parameter reading                                                   */
/* ------------------------------------------------------------------ */

/** Collects parameter problems for one check. */
export class Params {
  readonly #check: Readonly<DeclarativeCheck>;
  readonly #problems: string[] = [];
  readonly #known: Set<string>;

  constructor(check: Readonly<DeclarativeCheck>, known: readonly string[]) {
    this.#check = check;
    this.#known = new Set(['type', 'dataset', ...known]);
    for (const key of Object.keys(check)) {
      if (!this.#known.has(key)) this.#problems.push(`unknown parameter "${key}"`);
    }
    const ds = check['dataset'];
    if (ds !== undefined && (typeof ds !== 'string' || ds === '')) {
      this.#problems.push('"dataset" must be a non-empty string');
    }
  }

  get dataset(): string | undefined {
    const ds = this.#check['dataset'];
    return typeof ds === 'string' ? ds : undefined;
  }

  problem(message: string): void {
    this.#problems.push(message);
  }

  raw(name: string): JsonValue | undefined {
    return Object.prototype.hasOwnProperty.call(this.#check, name) ? this.#check[name] : undefined;
  }

  boolean(name: string, fallback: boolean): boolean {
    const v = this.raw(name);
    if (v === undefined) return fallback;
    if (typeof v !== 'boolean') {
      this.problem(`"${name}" must be true or false`);
      return fallback;
    }
    return v;
  }

  string(name: string, required: boolean): string | undefined {
    const v = this.raw(name);
    if (v === undefined) {
      if (required) this.problem(`"${name}" is required`);
      return undefined;
    }
    if (typeof v !== 'string' || v === '') {
      this.problem(`"${name}" must be a non-empty string`);
      return undefined;
    }
    return v;
  }

  selector(name: string): { text: string; segments: PathSegment[] } | undefined {
    const text = this.string(name, false);
    if (text === undefined) return undefined;
    try {
      return { text, segments: parseSelector(text) };
    } catch (error) {
      this.problem(`"${name}": ${(error as Error).message}`);
      return undefined;
    }
  }

  /** Reads `fields` (array) or `field` (single) as a list of selectors. */
  selectors(allowWildcard = true): { text: string; segments: PathSegment[] }[] {
    const many = this.raw('fields');
    const one = this.raw('field');
    if ((many === undefined) === (one === undefined)) {
      this.problem('give exactly one of "field" or "fields"');
      return [];
    }
    const list = many === undefined ? [one] : many;
    if (!Array.isArray(list) || list.length === 0) {
      this.problem('"fields" must be a non-empty array of field selectors');
      return [];
    }
    const out: { text: string; segments: PathSegment[] }[] = [];
    for (const item of list) {
      if (typeof item !== 'string') {
        this.problem('field selectors must be strings');
        continue;
      }
      try {
        const segments = parseSelector(item);
        if (!allowWildcard && segments.some((s) => s.kind === 'wildcard')) {
          this.problem(`"${item}": wildcards are not allowed here`);
        }
        out.push({ text: item, segments });
      } catch (error) {
        this.problem((error as Error).message);
      }
    }
    return out;
  }

  /** Reads one `field` selector. */
  field(): { text: string; segments: PathSegment[] } | undefined {
    const s = this.selector('field');
    if (s === undefined && this.raw('field') === undefined) this.problem('"field" is required');
    return s;
  }

  done(): void {
    if (this.#problems.length > 0) {
      const type: unknown = this.#check.type; // untyped callers may pass anything
      throw new InvalidCheckError(String(type), this.#problems);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Running over records                                                */
/* ------------------------------------------------------------------ */

const MAX_EVIDENCE = 500;

/** Counts checked values and collects evidence for failures and undecided values. */
export class Tally {
  checked = 0;
  failed = 0;
  undecided = 0;
  readonly failures: EvidenceInput[] = [];
  readonly unclear: EvidenceInput[] = [];
  readonly #clock: { checkTime(): void } | undefined;

  /**
   * Pass the rule's execution context to enforce its time limit: every 4096
   * values counted, the tally calls `checkTime()`.
   */
  constructor(clock?: { checkTime(): void }) {
    this.#clock = clock;
  }

  #tick(): void {
    if (this.#clock !== undefined && (this.checked & 4095) === 0) this.#clock.checkTime();
  }

  pass(): void {
    this.checked++;
    this.#tick();
  }

  fail(evidence: EvidenceInput): void {
    this.checked++;
    this.#tick();
    this.failed++;
    if (this.failures.length < MAX_EVIDENCE) this.failures.push(evidence);
  }

  unsure(evidence: EvidenceInput): void {
    this.checked++;
    this.#tick();
    this.undecided++;
    if (this.unclear.length < MAX_EVIDENCE) this.unclear.push(evidence);
  }

  /**
   * Turns the counts into a result. `what` describes the condition, for
   * example `"email" is a valid email address`; `unit` names what was counted.
   */
  result(what: string, unit = 'values'): RuleResult {
    if (this.failed > 0) {
      return {
        outcome: 'fail',
        message: `${this.failed} of ${this.checked} ${unit} fail: ${what}.`,
        evidence: this.failures,
      };
    }
    if (this.undecided > 0) {
      return {
        outcome: 'unknown',
        message: `${this.undecided} of ${this.checked} ${unit} could not be checked: ${what}.`,
        evidence: this.unclear,
      };
    }
    if (this.checked === 0) {
      return { outcome: 'unknown', message: `No ${unit} were found to check: ${what}.` };
    }
    return { outcome: 'pass', message: `All ${this.checked} ${unit} pass: ${what}.` };
  }
}

/**
 * Resolves the datasets a check applies to. Returns a result instead when
 * the data is missing, so the check can stop with `unknown`.
 */
export function targetDatasets(
  ctx: RuleExecutionContext,
  name: string | undefined,
): readonly Dataset[] | RuleResult {
  if (name !== undefined) {
    const ds = ctx.dataset(name);
    return ds === undefined
      ? { outcome: 'unknown', message: `Dataset "${name}" was not supplied.` }
      : [ds];
  }
  if (ctx.datasets.length === 0) return { outcome: 'unknown', message: 'No data was supplied.' };
  return ctx.datasets;
}

function isResult(x: unknown): x is RuleResult {
  return !Array.isArray(x);
}

/** Visits every value matched by a selector, skipping missing and null when asked. */
function forEachValue(
  datasets: readonly Dataset[],
  segments: PathSegment[],
  skipEmpty: boolean,
  visit: (value: JsonValue | undefined, at: EvidenceInput) => void,
): void {
  for (const ds of datasets) {
    ds.records.forEach((record, index) => {
      for (const m of resolveSelector(record, segments)) {
        if (skipEmpty && (m.value === undefined || m.value === null)) continue;
        visit(m.value, { dataset: ds.name, record: index, path: m.path });
      }
    });
  }
}

/* ------------------------------------------------------------------ */
/* Check types                                                         */
/* ------------------------------------------------------------------ */

/** `required`: the fields are present, not null and (unless `allowEmpty`) not blank text. */
export const requiredCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'fields', 'allowEmpty']);
    const fields = p.selectors();
    const allowEmpty = p.boolean('allowEmpty', false);
    p.done();
    return { dataset: p.dataset, fields, allowEmpty };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    for (const field of params.fields) {
      forEachValue(datasets, field.segments, false, (value, at) => {
        if (value === undefined) tally.fail({ ...at, note: 'missing' });
        else if (value === null) tally.fail({ ...at, note: 'null' });
        else if (!params.allowEmpty && typeof value === 'string' && value.trim() === '') {
          tally.fail({ ...at, note: 'empty' });
        } else tally.pass();
      });
    }
    const names = params.fields.map((f) => `"${f.text}"`).join(', ');
    return tally.result(`${names} must have a value`);
  },
});

const TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'] as const;
type TypeName = (typeof TYPES)[number];

/** `type`: present values have one of the given JSON types. */
export const typeCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'types']);
    const field = p.field();
    const raw = p.raw('types');
    const list = typeof raw === 'string' ? [raw] : raw;
    const types: TypeName[] = [];
    if (!Array.isArray(list) || list.length === 0)
      p.problem(`"types" must be one of ${TYPES.join(', ')} or a list of them`);
    else
      for (const t of list) {
        if (typeof t === 'string' && (TYPES as readonly string[]).includes(t))
          types.push(t as TypeName);
        else p.problem(`unknown type ${JSON.stringify(t)}; use ${TYPES.join(', ')}`);
      }
    p.done();
    return { dataset: p.dataset, field: field as NonNullable<typeof field>, types };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    forEachValue(datasets, params.field.segments, false, (value, at) => {
      if (value === undefined) return;
      const actual = jsonType(value);
      const ok = params.types.some(
        (t) =>
          t === actual || (t === 'integer' && typeof value === 'number' && Number.isInteger(value)),
      );
      if (ok) tally.pass();
      else
        tally.fail({
          ...at,
          maskedValue: maskValue(value),
          note: `expected ${params.types.join(' or ')}, found ${actual}`,
        });
    });
    return tally.result(`"${params.field.text}" must be ${params.types.join(' or ')}`);
  },
});

/** `format`: present values are text in a built-in `format` or matching a safe `pattern`. */
export const formatCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'format', 'pattern', 'flags']);
    const field = p.field();
    const format = p.raw('format');
    const pattern = p.string('pattern', false);
    const flags = p.string('flags', false) ?? '';
    let regex: RegExp | undefined;
    if ((format === undefined) === (pattern === undefined))
      p.problem('give exactly one of "format" or "pattern"');
    if (format !== undefined && !isFormatName(format)) {
      p.problem(`unknown format ${JSON.stringify(format)}; use ${FORMAT_NAMES.join(', ')}`);
    }
    if (pattern !== undefined) {
      try {
        regex = compileSafeRegex(pattern, flags);
      } catch (error) {
        p.problem((error as Error).message);
      }
    }
    p.done();
    return {
      dataset: p.dataset,
      field: field as NonNullable<typeof field>,
      format: format as FormatName | undefined,
      regex,
      label:
        format === undefined
          ? `the pattern /${String(pattern)}/`
          : `format "${typeof format === 'string' ? format : JSON.stringify(format)}"`,
    };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    forEachValue(datasets, params.field.segments, true, (value, at) => {
      if (typeof value !== 'string') {
        tally.fail({
          ...at,
          maskedValue: maskValue(value),
          note: `expected text, found ${jsonType(value)}`,
        });
        return;
      }
      const ok =
        params.regex === undefined
          ? matchesFormat(params.format as FormatName, value)
          : safeTest(params.regex, value);
      if (ok === undefined) tally.unsure({ ...at, note: 'value too long to test' });
      else if (ok) tally.pass();
      else
        tally.fail({
          ...at,
          maskedValue: maskValue(value),
          note: `does not match ${params.label}`,
        });
    });
    return tally.result(`"${params.field.text}" must match ${params.label}`);
  },
});

type Bound =
  { kind: 'number'; value: number } | { kind: 'date'; value: number | 'asOf'; text: string };

/** `range`: numbers, dates or lengths within bounds. Bounds may be `"$asOf"` for dates. */
export const rangeCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, [
      'field',
      'min',
      'max',
      'exclusiveMin',
      'exclusiveMax',
      'minLength',
      'maxLength',
    ]);
    const field = p.field();
    const bounds: Partial<Record<'min' | 'max' | 'exclusiveMin' | 'exclusiveMax', Bound>> = {};
    for (const name of ['min', 'max', 'exclusiveMin', 'exclusiveMax'] as const) {
      const v = p.raw(name);
      if (v === undefined) continue;
      if (typeof v === 'number') bounds[name] = { kind: 'number', value: v };
      else if (v === '$asOf') bounds[name] = { kind: 'date', value: 'asOf', text: v };
      else if (typeof v === 'string' && parseIsoTimestamp(v) !== null) {
        bounds[name] = { kind: 'date', value: parseIsoTimestamp(v) as number, text: v };
      } else p.problem(`"${name}" must be a number, an ISO date or "$asOf"`);
    }
    const kinds = new Set(Object.values(bounds).map((b) => b.kind));
    if (kinds.size > 1) p.problem('bounds must all be numbers or all be dates');
    const lengths: { minLength?: number; maxLength?: number } = {};
    for (const name of ['minLength', 'maxLength'] as const) {
      const v = p.raw(name);
      if (v === undefined) continue;
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) lengths[name] = v;
      else p.problem(`"${name}" must be a whole number of 0 or more`);
    }
    if (Object.keys(bounds).length === 0 && Object.keys(lengths).length === 0) {
      p.problem('give at least one of min, max, exclusiveMin, exclusiveMax, minLength, maxLength');
    }
    p.done();
    const describe = [
      ...Object.entries(bounds).map(([k, b]) => `${k} ${b.kind === 'number' ? b.value : b.text}`),
      ...Object.entries(lengths).map(([k, v]) => `${k} ${v}`),
    ].join(', ');
    return {
      dataset: p.dataset,
      field: field as NonNullable<typeof field>,
      bounds,
      lengths,
      kind: [...kinds][0],
      describe,
    };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const asOf = parseIsoTimestamp(ctx.asOf) as number;
    const tally = new Tally(ctx);
    forEachValue(datasets, params.field.segments, true, (value, at) => {
      const problems: string[] = [];
      if (params.kind !== undefined) {
        let n: number | null = null;
        if (params.kind === 'number') {
          if (typeof value === 'number') n = value;
          else if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim()))
            n = Number(value.trim());
        } else if (typeof value === 'string') n = parseIsoTimestamp(value);
        if (n === null) {
          tally.fail({ ...at, maskedValue: maskValue(value), note: `not a ${params.kind}` });
          return;
        }
        const b = (x: Bound): number => (x.value === 'asOf' ? asOf : x.value);
        const { min, max, exclusiveMin, exclusiveMax } = params.bounds;
        if (min !== undefined && n < b(min)) problems.push('below minimum');
        if (max !== undefined && n > b(max)) problems.push('above maximum');
        if (exclusiveMin !== undefined && n <= b(exclusiveMin))
          problems.push('not above exclusive minimum');
        if (exclusiveMax !== undefined && n >= b(exclusiveMax))
          problems.push('not below exclusive maximum');
      }
      if (params.lengths.minLength !== undefined || params.lengths.maxLength !== undefined) {
        const len =
          typeof value === 'string'
            ? Array.from(value).length
            : Array.isArray(value)
              ? value.length
              : null;
        if (len === null) {
          tally.fail({ ...at, maskedValue: maskValue(value), note: 'has no length' });
          return;
        }
        if (params.lengths.minLength !== undefined && len < params.lengths.minLength)
          problems.push('too short');
        if (params.lengths.maxLength !== undefined && len > params.lengths.maxLength)
          problems.push('too long');
      }
      if (problems.length === 0) tally.pass();
      else tally.fail({ ...at, maskedValue: maskValue(value), note: problems.join(', ') });
    });
    return tally.result(`"${params.field.text}" must be within ${params.describe}`);
  },
});

/** `enum`: present values are one of `values`. */
export const enumCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'values', 'ignoreCase']);
    const field = p.field();
    const ignoreCase = p.boolean('ignoreCase', false);
    const raw = p.raw('values');
    const values = new Set<string>();
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > 10_000) {
      p.problem('"values" must be a list of 1 to 10000 allowed values');
    } else
      for (const v of raw) {
        if (v !== null && typeof v === 'object')
          p.problem('"values" may contain only text, numbers and booleans');
        else
          values.add(
            ignoreCase && typeof v === 'string' ? `s:${v.toLowerCase()}` : canonicalJson(v),
          );
      }
    p.done();
    const shown = Array.isArray(raw)
      ? raw
          .slice(0, 10)
          .map((v) => JSON.stringify(v))
          .join(', ')
      : '';
    const more = Array.isArray(raw) && raw.length > 10 ? `, … (${raw.length} values)` : '';
    return {
      dataset: p.dataset,
      field: field as NonNullable<typeof field>,
      values,
      ignoreCase,
      describe: `one of ${shown}${more}`,
    };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    forEachValue(datasets, params.field.segments, true, (value, at) => {
      const key =
        params.ignoreCase && typeof value === 'string'
          ? `s:${value.toLowerCase()}`
          : typeof value === 'object'
            ? undefined
            : canonicalJson(value);
      if (key !== undefined && params.values.has(key)) tally.pass();
      else tally.fail({ ...at, maskedValue: maskValue(value), note: 'not an allowed value' });
    });
    return tally.result(`"${params.field.text}" must be ${params.describe}`);
  },
});

/** `unique`: no two records share the same value(s) of the key fields. */
export const uniqueCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'fields', 'ignoreCase']);
    const fields = p.selectors(false);
    const ignoreCase = p.boolean('ignoreCase', false);
    p.done();
    return { dataset: p.dataset, fields, ignoreCase };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    const label = params.fields.map((f) => `"${f.text}"`).join(' + ');
    for (const ds of datasets) {
      const firstSeen = new Map<string, number>();
      ds.records.forEach((record, index) => {
        if ((index & 4095) === 0) ctx.checkTime();
        const values: JsonValue[] = [];
        for (const f of params.fields) {
          const v = resolveSelector(record, f.segments)[0]?.value;
          if (v === undefined || v === null) return;
          values.push(params.ignoreCase && typeof v === 'string' ? v.toLowerCase() : v);
        }
        const key = canonicalJson(values);
        const first = firstSeen.get(key);
        const path =
          params.fields.length === 1 ? (params.fields[0] as { text: string }).text : undefined;
        if (first === undefined) {
          firstSeen.set(key, index);
          tally.pass();
        } else {
          tally.fail({
            dataset: ds.name,
            record: index,
            ...(path === undefined ? {} : { path }),
            note: `same ${label} as record ${first}`,
            category: 'integrity.duplicate-key',
            related: [{ dataset: ds.name, record: first }],
          });
        }
      });
    }
    return tally.result(`${label} must be unique`, 'records');
  },
});

/** `expression`: a boolean expression holds for every record (where `when` holds). */
export const expressionCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['expression', 'when']);
    const compile = (name: string): CompiledExpression | undefined => {
      const source = p.string(name, name === 'expression');
      if (source === undefined) return undefined;
      try {
        return compileExpression(source);
      } catch (error) {
        p.problem((error as Error).message);
        return undefined;
      }
    };
    const expression = compile('expression');
    const when = compile('when');
    p.done();
    return { dataset: p.dataset, expression: expression as CompiledExpression, when };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const env = { asOf: ctx.asOf };
    const tally = new Tally(ctx);
    const fields = params.expression.fields.join(', ');
    for (const ds of datasets) {
      ds.records.forEach((record, index) => {
        if ((index & 4095) === 0) ctx.checkTime();
        if (params.when !== undefined && params.when.evaluate(record, env) !== true) return;
        const result = params.expression.evaluate(record, env);
        const at: EvidenceInput = { dataset: ds.name, record: index };
        if (result === true) tally.pass();
        else if (result === false)
          tally.fail({
            ...at,
            note: fields === '' ? 'condition is false' : `condition is false (fields: ${fields})`,
          });
        else if (result === null)
          tally.unsure({
            ...at,
            note:
              fields === ''
                ? 'cannot be decided'
                : `cannot be decided; missing or mismatched values in: ${fields}`,
          });
        else tally.unsure({ ...at, note: 'expression did not give true or false' });
      });
    }
    const condition =
      params.when === undefined
        ? params.expression.source
        : `${params.expression.source} (when ${params.when.source})`;
    return tally.result(condition, 'records');
  },
});

/** `record-count`: the dataset has between `min` and `max` records. */
export const recordCountCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['min', 'max']);
    const read = (name: string): number | undefined => {
      const v = p.raw(name);
      if (v === undefined) return undefined;
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
      p.problem(`"${name}" must be a whole number of 0 or more`);
      return undefined;
    };
    const min = read('min');
    const max = read('max');
    if (min === undefined && max === undefined) p.problem('give "min", "max" or both');
    p.done();
    return { dataset: p.dataset, min, max };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    for (const ds of datasets) {
      const n = ds.records.length;
      if (
        (params.min !== undefined && n < params.min) ||
        (params.max !== undefined && n > params.max)
      ) {
        tally.fail({ dataset: ds.name, note: `has ${n} records` });
      } else tally.pass();
    }
    const range = [
      params.min === undefined ? '' : `at least ${params.min}`,
      params.max === undefined ? '' : `at most ${params.max}`,
    ]
      .filter(Boolean)
      .join(' and ');
    return tally.result(`each dataset must have ${range} records`, 'datasets');
  },
});

/** The check types every engine has by default. */
/** Turns a key value into comparable text; undefined for values that cannot be keys. */
function keyText(value: JsonValue | undefined, ignoreCase: boolean): string | undefined {
  if (typeof value === 'string') return ignoreCase ? value.toLowerCase() : value;
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined;
  if (typeof value === 'boolean') return String(value);
  return undefined;
}

/**
 * `reference`: every value of `field` (or the combined `fields`) exists in
 * `target.dataset` at `target.field` (or `target.fields`). Numbers and text
 * compare by their text, so `7` in JSON matches `"7"` from CSV. Missing and
 * null references are skipped; use `required` to demand them.
 */
export const referenceCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'fields', 'target', 'ignoreCase']);
    const fields = p.selectors(true);
    const ignoreCase = p.boolean('ignoreCase', false);
    const target = p.raw('target');
    let targetDataset: string | undefined;
    let targetFields: { text: string; segments: PathSegment[] }[] = [];
    if (target === null || typeof target !== 'object' || Array.isArray(target)) {
      p.problem('"target" must be an object with "dataset" and "field" or "fields"');
    } else {
      const t = new Params({ type: 'reference', ...target }, ['field', 'fields']);
      targetFields = t.selectors(false);
      targetDataset = t.dataset;
      if (targetDataset === undefined) p.problem('"target.dataset" is required');
      try {
        t.done();
      } catch (error) {
        for (const problem of (error as InvalidCheckError).problems)
          p.problem(`target: ${problem}`);
      }
    }
    if (fields.length > 1 && fields.some((f) => f.segments.some((s) => s.kind === 'wildcard'))) {
      p.problem('wildcards are allowed only with a single "field"');
    }
    if (targetFields.length > 0 && fields.length > 0 && targetFields.length !== fields.length) {
      p.problem('"fields" and "target.fields" must have the same length');
    }
    p.done();
    return {
      dataset: p.dataset,
      fields,
      ignoreCase,
      target: { dataset: targetDataset as string, fields: targetFields },
    };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const target = ctx.dataset(params.target.dataset);
    if (target === undefined) {
      return {
        outcome: 'unknown',
        message: `Dataset "${params.target.dataset}" was not supplied, so references to it cannot be checked.`,
      };
    }
    const keyOf = (values: (JsonValue | undefined)[]): string | undefined => {
      const parts: string[] = [];
      for (const v of values) {
        const k = keyText(v, params.ignoreCase);
        if (k === undefined) return undefined;
        parts.push(k);
      }
      return parts.length === 1 ? parts[0] : canonicalJson(parts);
    };
    const known = new Set<string>();
    for (const record of target.records) {
      const key = keyOf(
        params.target.fields.map((f) => resolveSelector(record, f.segments)[0]?.value),
      );
      if (key !== undefined) known.add(key);
    }
    const tally = new Tally(ctx);
    const label = params.fields.map((f) => `"${f.text}"`).join(' + ');
    const targetLabel = params.target.fields.map((f) => `"${f.text}"`).join(' + ');
    const what = `${label} must match ${targetLabel} in ${params.target.dataset}`;
    for (const ds of datasets) {
      ds.records.forEach((record, index) => {
        if ((index & 4095) === 0) ctx.checkTime();
        if (params.fields.length === 1) {
          const field = params.fields[0] as { segments: PathSegment[] };
          for (const m of resolveSelector(record, field.segments)) {
            if (m.value === undefined || m.value === null) continue;
            const key = keyOf([m.value]);
            const at = { dataset: ds.name, record: index, path: m.path };
            if (key === undefined) tally.unsure({ ...at, note: 'not a usable key value' });
            else if (known.has(key)) tally.pass();
            else
              tally.fail({
                ...at,
                maskedValue: maskValue(m.value),
                note: `no matching record in ${params.target.dataset}`,
                category: 'integrity.orphan',
              });
          }
          return;
        }
        const values = params.fields.map((f) => resolveSelector(record, f.segments)[0]?.value);
        if (values.some((v) => v === undefined || v === null)) return;
        const key = keyOf(values);
        const at = { dataset: ds.name, record: index };
        if (key === undefined) tally.unsure({ ...at, note: 'not a usable key value' });
        else if (known.has(key)) tally.pass();
        else
          tally.fail({
            ...at,
            note: `no matching record in ${params.target.dataset}`,
            category: 'integrity.orphan',
          });
      });
    }
    return tally.result(what, 'references');
  },
});

/** `checksum`: text values carry a correct check digit for `algorithm`. */
export const checksumCheck = defineCheck({
  prepare(check) {
    const p = new Params(check, ['field', 'algorithm']);
    const field = p.field();
    const algorithm = p.raw('algorithm');
    if (!isChecksumAlgorithm(algorithm)) {
      p.problem(`"algorithm" must be one of ${CHECKSUM_ALGORITHMS.join(', ')}`);
    }
    p.done();
    return {
      dataset: p.dataset,
      field: field as { text: string; segments: PathSegment[] },
      algorithm: algorithm as (typeof CHECKSUM_ALGORITHMS)[number],
    };
  },
  run(params, ctx) {
    const datasets = targetDatasets(ctx, params.dataset);
    if (isResult(datasets)) return datasets;
    const tally = new Tally(ctx);
    forEachValue(datasets, params.field.segments, true, (value, at) => {
      let text: string | undefined;
      if (typeof value === 'string') text = value;
      else if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
        text = String(value);
      if (text === undefined) {
        tally.unsure({ ...at, maskedValue: maskValue(value), note: 'not an identifier value' });
      } else if (text.trim() === '') {
        // Blank text is a missing value; `required` reports it.
      } else if (checksumValid(params.algorithm, text)) tally.pass();
      else
        tally.fail({
          ...at,
          maskedValue: maskValue(value),
          note: `${params.algorithm} check digit is wrong or the format is invalid`,
          category: 'integrity.checksum',
        });
    });
    return tally.result(`"${params.field.text}" has a valid ${params.algorithm} check digit`);
  },
});

/** Check types that examine records. */
export const DATA_CHECKS = {
  required: requiredCheck,
  type: typeCheck,
  format: formatCheck,
  range: rangeCheck,
  enum: enumCheck,
  unique: uniqueCheck,
  expression: expressionCheck,
  'record-count': recordCountCheck,
  reference: referenceCheck,
  checksum: checksumCheck,
} as const;
