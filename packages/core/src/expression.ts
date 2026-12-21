/**
 * A small, safe expression language for cross-field checks, for example
 *
 *     end_date == null || date(end_date) >= date(start_date)
 *     status in ['active', 'paused'] && len(trim(name)) > 0
 *
 * Expressions are parsed into a tree once and interpreted; there is no
 * `eval`, no loops, no assignment and no access outside the record, so the
 * cost of evaluation is bounded by the size of the expression.
 *
 * Logic is three-valued. A missing field is `null`; comparisons and
 * arithmetic involving `null` or mismatched types give `null` ("cannot
 * tell"); `&&`, `||` and `!` follow Kleene logic. A check whose expression
 * gives `null` for a record is undecided for that record, never a pass.
 */
import { WorldCheckError } from './errors.js';
import { parseSelector, resolveSelector, type PathSegment } from './paths.js';
import { compileSafeRegex, safeTest } from './safe-regex.js';
import type { JsonValue } from './types.js';

export const MAX_EXPRESSION_LENGTH = 2_000;
const MAX_TOKENS = 1_000;
const MAX_DEPTH = 48;

/** An expression that cannot be compiled. */
export class ExpressionError extends WorldCheckError {
  constructor(source: string, message: string) {
    const shown = source.length > 80 ? `${source.slice(0, 79)}…` : source;
    super('invalid_expression', `Invalid expression "${shown}": ${message}`);
    this.name = 'ExpressionError';
  }
}

/** Values an expression works with. */
export type ExprValue = JsonValue;

/** What an expression can see besides the record. */
export interface ExpressionEnv {
  /** Reference date of the run, `YYYY-MM-DD`. */
  asOf: string;
}

export interface CompiledExpression {
  readonly source: string;
  /** Field paths the expression reads, sorted and de-duplicated. */
  readonly fields: readonly string[];
  evaluate(record: JsonValue, env: ExpressionEnv): ExprValue;
}

type Node =
  | { t: 'lit'; v: ExprValue }
  | { t: 'field'; segments: PathSegment[]; path: string }
  | { t: 'array'; items: Node[] }
  | { t: 'unary'; op: '!' | '-'; e: Node }
  | { t: 'bin'; op: BinaryOp; l: Node; r: Node }
  | { t: 'call'; fn: FunctionName; args: Node[]; regex?: RegExp };

type BinaryOp =
  '||' | '&&' | '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | '+' | '-' | '*' | '/' | '%';

type Token =
  | { k: 'num'; v: number; pos: number }
  | { k: 'str'; v: string; pos: number }
  | { k: 'id'; v: string; pos: number }
  | { k: 'op'; v: string; pos: number }
  | { k: 'end'; pos: number };

const FUNCTIONS = {
  len: [1, 1],
  lower: [1, 1],
  upper: [1, 1],
  trim: [1, 1],
  is_null: [1, 1],
  is_empty: [1, 1],
  number: [1, 1],
  date: [1, 1],
  days: [1, 1],
  as_of: [0, 0],
  abs: [1, 1],
  min: [1, 16],
  max: [1, 16],
  coalesce: [1, 16],
  contains: [2, 2],
  starts_with: [2, 2],
  ends_with: [2, 2],
  matches: [2, 3],
  field: [1, 1],
} as const satisfies Record<string, readonly [number, number]>;

type FunctionName = Exclude<keyof typeof FUNCTIONS, 'field'>;

const OPERATORS = [
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '<',
  '>',
  '!',
  '+',
  '-',
  '*',
  '/',
  '%',
  '(',
  ')',
  '[',
  ']',
  ',',
  '.',
];
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
const DAY_MS = 86_400_000;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const fail = (msg: string): never => {
    throw new ExpressionError(source, `${msg} at position ${i}`);
  };
  while (i < source.length) {
    const c = source[i] as string;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const pos = i;
    if (/[0-9]/.test(c)) {
      const m = /^(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(source.slice(i));
      const text = (m as RegExpExecArray)[0];
      const v = Number(text);
      if (!Number.isFinite(v)) fail('number out of range');
      tokens.push({ k: 'num', v, pos });
      i += text.length;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      let v = '';
      while (j < source.length && source[j] !== c) {
        if (source[j] === '\\') {
          const e = source[j + 1];
          const map: Record<string, string> = {
            n: '\n',
            t: '\t',
            r: '\r',
            '\\': '\\',
            '"': '"',
            "'": "'",
          };
          const decoded = e === undefined ? undefined : map[e];
          if (decoded === undefined) {
            i = j;
            fail('unsupported escape');
          }
          v += decoded as string;
          j += 2;
        } else {
          v += source[j] as string;
          j++;
        }
      }
      if (j >= source.length) fail('unterminated string');
      tokens.push({ k: 'str', v, pos });
      i = j + 1;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i)) as RegExpExecArray;
      tokens.push({ k: 'id', v: m[0], pos });
      i += m[0].length;
    } else {
      const op = OPERATORS.find((o) => source.startsWith(o, i));
      if (op === undefined) fail(`unexpected character "${c}"`);
      tokens.push({ k: 'op', v: op as string, pos });
      i += (op as string).length;
    }
    if (tokens.length > MAX_TOKENS) fail(`more than ${MAX_TOKENS} tokens`);
  }
  tokens.push({ k: 'end', pos: source.length });
  return tokens;
}

class Parser {
  readonly #tokens: Token[];
  readonly #source: string;
  #i = 0;
  #depth = 0;
  readonly fields = new Set<string>();

  constructor(source: string) {
    this.#source = source;
    this.#tokens = tokenize(source);
  }

  parse(): Node {
    const node = this.#or();
    const t = this.#peek();
    if (t.k !== 'end') this.#fail(`unexpected ${describe(t)}`, t.pos);
    return node;
  }

  #fail(message: string, pos: number): never {
    throw new ExpressionError(this.#source, `${message} at position ${pos}`);
  }

  #peek(): Token {
    return this.#tokens[this.#i] as Token;
  }

  #next(): Token {
    return this.#tokens[this.#i++] as Token;
  }

  #isOp(v: string): boolean {
    const t = this.#peek();
    return t.k === 'op' && t.v === v;
  }

  #expectOp(v: string): void {
    const t = this.#next();
    if (t.k !== 'op' || t.v !== v) this.#fail(`expected "${v}" but found ${describe(t)}`, t.pos);
  }

  #enter(): void {
    if (++this.#depth > MAX_DEPTH)
      this.#fail(`nested deeper than ${MAX_DEPTH} levels`, this.#peek().pos);
  }

  #binary(next: () => Node, ops: readonly string[]): Node {
    let left = next();
    for (;;) {
      const t = this.#peek();
      const isIn = t.k === 'id' && t.v === 'in' && ops.includes('in');
      if (!isIn && !(t.k === 'op' && ops.includes(t.v))) return left;
      this.#next();
      const right = next();
      left = {
        t: 'bin',
        op: (isIn ? 'in' : (t as { v: string }).v) as BinaryOp,
        l: left,
        r: right,
      };
    }
  }

  #or = (): Node => this.#binary(this.#and, ['||']);
  #and = (): Node => this.#binary(this.#equality, ['&&']);
  #equality = (): Node => this.#binary(this.#relational, ['==', '!=']);
  #relational = (): Node => this.#binary(this.#additive, ['<', '<=', '>', '>=', 'in']);
  #additive = (): Node => this.#binary(this.#multiplicative, ['+', '-']);
  #multiplicative = (): Node => this.#binary(this.#unary, ['*', '/', '%']);

  #unary = (): Node => {
    if (this.#isOp('!') || this.#isOp('-')) {
      const op = (this.#next() as { v: string }).v as '!' | '-';
      this.#enter();
      const e = this.#unary();
      this.#depth--;
      return { t: 'unary', op, e };
    }
    return this.#primary();
  };

  #primary(): Node {
    const t = this.#next();
    if (t.k === 'num' || t.k === 'str') return { t: 'lit', v: t.v };
    if (t.k === 'op' && t.v === '(') {
      this.#enter();
      const e = this.#or();
      this.#depth--;
      this.#expectOp(')');
      return e;
    }
    if (t.k === 'op' && t.v === '[') {
      const items: Node[] = [];
      this.#enter();
      if (!this.#isOp(']')) {
        for (;;) {
          items.push(this.#or());
          if (!this.#isOp(',')) break;
          this.#next();
        }
      }
      this.#depth--;
      this.#expectOp(']');
      return { t: 'array', items };
    }
    if (t.k === 'id') {
      if (t.v === 'true' || t.v === 'false') return { t: 'lit', v: t.v === 'true' };
      if (t.v === 'null') return { t: 'lit', v: null };
      if (t.v === 'in') this.#fail('unexpected "in"', t.pos);
      if (this.#isOp('(')) return this.#call(t.v, t.pos);
      return this.#field(t.v);
    }
    return this.#fail(`unexpected ${describe(t)}`, t.pos);
  }

  #field(first: string): Node {
    let selector = first;
    for (;;) {
      if (this.#isOp('.')) {
        this.#next();
        const t = this.#next();
        if (t.k !== 'id')
          this.#fail(`expected a field name after "." but found ${describe(t)}`, t.pos);
        selector += `.${(t as { v: string }).v}`;
      } else if (this.#isOp('[')) {
        this.#next();
        const t = this.#next();
        if (t.k === 'num' && Number.isInteger(t.v)) selector += `[${t.v}]`;
        else if (t.k === 'str') selector += `[${JSON.stringify(t.v)}]`;
        else this.#fail('expected an index or a quoted key in "[ ]"', t.pos);
        this.#expectOp(']');
      } else break;
    }
    return this.#fieldNode(selector);
  }

  #fieldNode(selector: string): Node {
    let segments: PathSegment[];
    try {
      segments = parseSelector(selector);
    } catch (error) {
      return this.#fail((error as Error).message, this.#peek().pos);
    }
    if (segments.some((s) => s.kind === 'wildcard')) {
      this.#fail('wildcards are not allowed in expressions', this.#peek().pos);
    }
    this.fields.add(selector);
    return { t: 'field', segments, path: selector };
  }

  #call(name: string, pos: number): Node {
    if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, name))
      this.#fail(`unknown function "${name}"`, pos);
    const [min, max] = FUNCTIONS[name as keyof typeof FUNCTIONS];
    this.#expectOp('(');
    const args: Node[] = [];
    this.#enter();
    if (!this.#isOp(')')) {
      for (;;) {
        args.push(this.#or());
        if (!this.#isOp(',')) break;
        this.#next();
      }
    }
    this.#depth--;
    this.#expectOp(')');
    if (args.length < min || args.length > max) {
      this.#fail(`${name}() takes ${min === max ? min : `${min} to ${max}`} argument(s)`, pos);
    }
    if (name === 'field') {
      const arg = args[0] as Node;
      if (arg.t !== 'lit' || typeof arg.v !== 'string')
        this.#fail('field() needs a literal string', pos);
      return this.#fieldNode((arg as { v: string }).v);
    }
    if (name === 'matches') {
      const pattern = args[1] as Node;
      const flags = args[2];
      if (pattern.t !== 'lit' || typeof pattern.v !== 'string') {
        this.#fail('matches() needs a literal pattern', pos);
      }
      if (flags !== undefined && (flags.t !== 'lit' || typeof flags.v !== 'string')) {
        this.#fail('matches() needs literal flags', pos);
      }
      let regex: RegExp;
      try {
        regex = compileSafeRegex(
          (pattern as { v: string }).v,
          flags === undefined ? '' : (flags as { v: string }).v,
        );
      } catch (error) {
        return this.#fail((error as Error).message, pos);
      }
      return { t: 'call', fn: 'matches', args, regex };
    }
    return { t: 'call', fn: name as FunctionName, args };
  }
}

function describe(t: Token): string {
  if (t.k === 'end') return 'end of expression';
  if (t.k === 'str') return 'a string';
  if (t.k === 'num') return 'a number';
  return `"${t.v}"`;
}

/** Parses an ISO date or date-time with an explicit offset into epoch milliseconds. */
export function parseIsoTimestamp(value: string): number | null {
  if (ISO_DATE.test(value)) {
    const ms = Date.parse(`${value}T00:00:00Z`);
    return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value ? null : ms;
  }
  if (ISO_DATE_TIME.test(value)) {
    const ms = Date.parse(value);
    const day = value.slice(0, 10);
    // Reject impossible calendar dates such as 2023-02-30T00:00Z.
    if (Number.isNaN(ms) || parseIsoTimestamp(day) === null) return null;
    return ms;
  }
  return null;
}

function equals(a: ExprValue, b: ExprValue): boolean | null {
  if (a === null || b === null) return a === b;
  if (typeof a === 'object' || typeof b === 'object') return null;
  return a === b;
}

function compare(a: ExprValue, b: ExprValue): number | null {
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  return null;
}

function num(v: ExprValue): number | null {
  return typeof v === 'number' ? v : null;
}

function evaluate(node: Node, record: JsonValue, env: ExpressionEnv): ExprValue {
  switch (node.t) {
    case 'lit':
      return node.v;
    case 'field': {
      const value = resolveSelector(record, node.segments)[0]?.value;
      return value === undefined ? null : value;
    }
    case 'array':
      return node.items.map((n) => evaluate(n, record, env));
    case 'unary': {
      const v = evaluate(node.e, record, env);
      if (node.op === '!') return typeof v === 'boolean' ? !v : null;
      return typeof v === 'number' ? -v : null;
    }
    case 'bin':
      return evaluateBinary(node.op, node.l, node.r, record, env);
    case 'call':
      return evaluateCall(node, record, env);
  }
}

function evaluateBinary(
  op: BinaryOp,
  l: Node,
  r: Node,
  record: JsonValue,
  env: ExpressionEnv,
): ExprValue {
  if (op === '&&' || op === '||') {
    const a = evaluate(l, record, env);
    const decisive = op === '||';
    if (a === decisive) return decisive;
    const b = evaluate(r, record, env);
    if (b === decisive) return decisive;
    return a === !decisive && b === !decisive ? !decisive : null;
  }
  const a = evaluate(l, record, env);
  const b = evaluate(r, record, env);
  switch (op) {
    case '==':
      return equals(a, b);
    case '!=': {
      const eq = equals(a, b);
      return eq === null ? null : !eq;
    }
    case '<':
    case '<=':
    case '>':
    case '>=': {
      const c = compare(a, b);
      if (c === null) return null;
      return op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : c >= 0;
    }
    case 'in': {
      if (a === null || !Array.isArray(b)) return null;
      let unknown = false;
      for (const item of b) {
        const eq = equals(a, item);
        if (eq === true) return true;
        if (eq === null) unknown = true;
      }
      return unknown ? null : false;
    }
    case '+':
      if (typeof a === 'string' && typeof b === 'string') return a + b;
      return num(a) !== null && num(b) !== null ? (a as number) + (b as number) : null;
    default: {
      const x = num(a);
      const y = num(b);
      if (x === null || y === null) return null;
      if (op === '-') return x - y;
      if (op === '*') return x * y;
      if (y === 0) return null;
      return op === '/' ? x / y : x % y;
    }
  }
}

function evaluateCall(
  node: Extract<Node, { t: 'call' }>,
  record: JsonValue,
  env: ExpressionEnv,
): ExprValue {
  const args = node.args.map((a) => evaluate(a, record, env));
  const [x, y] = args as [ExprValue, ExprValue];
  switch (node.fn) {
    case 'len':
      if (typeof x === 'string') return Array.from(x).length;
      if (Array.isArray(x)) return x.length;
      if (x !== null && typeof x === 'object') return Object.keys(x).length;
      return null;
    case 'lower':
      return typeof x === 'string' ? x.toLowerCase() : null;
    case 'upper':
      return typeof x === 'string' ? x.toUpperCase() : null;
    case 'trim':
      return typeof x === 'string' ? x.trim() : null;
    case 'is_null':
      return x === null;
    case 'is_empty':
      if (x === null) return true;
      if (typeof x === 'string') return x.trim() === '';
      if (Array.isArray(x)) return x.length === 0;
      if (typeof x === 'object') return Object.keys(x).length === 0;
      return false;
    case 'number':
      if (typeof x === 'number') return x;
      return typeof x === 'string' && NUMBER.test(x.trim()) ? Number(x.trim()) : null;
    case 'date':
      return typeof x === 'string' ? parseIsoTimestamp(x) : null;
    case 'days':
      return typeof x === 'number' ? x / DAY_MS : null;
    case 'as_of':
      return parseIsoTimestamp(env.asOf);
    case 'abs':
      return typeof x === 'number' ? Math.abs(x) : null;
    case 'min':
    case 'max': {
      if (!args.every((a) => typeof a === 'number')) return null;
      return node.fn === 'min' ? Math.min(...args) : Math.max(...args);
    }
    case 'coalesce':
      return args.find((a) => a !== null) ?? null;
    case 'contains':
      if (typeof x === 'string' && typeof y === 'string') return x.includes(y);
      if (Array.isArray(x)) {
        let unknown = false;
        for (const item of x) {
          const eq = equals(item, y);
          if (eq === true) return true;
          if (eq === null) unknown = true;
        }
        return unknown ? null : false;
      }
      return null;
    case 'starts_with':
      return typeof x === 'string' && typeof y === 'string' ? x.startsWith(y) : null;
    case 'ends_with':
      return typeof x === 'string' && typeof y === 'string' ? x.endsWith(y) : null;
    case 'matches':
      if (typeof x !== 'string') return null;
      return safeTest(node.regex as RegExp, x) ?? null;
  }
}

/**
 * Compiles an expression.
 *
 * @throws ExpressionError with the position of the problem.
 */
export function compileExpression(source: string): CompiledExpression {
  const input: unknown = source; // untyped callers may pass anything
  if (typeof input !== 'string' || input.trim() === '') {
    throw new ExpressionError(String(input), 'must be a non-empty string');
  }
  if (source.length > MAX_EXPRESSION_LENGTH) {
    throw new ExpressionError(source, `longer than ${MAX_EXPRESSION_LENGTH} characters`);
  }
  const parser = new Parser(source);
  const root = parser.parse();
  const fields = Object.freeze([...parser.fields].sort());
  return Object.freeze({
    source,
    fields,
    evaluate: (record: JsonValue, env: ExpressionEnv) => evaluate(root, record, env),
  });
}
