/**
 * Streaming CSV input (RFC 4180, tolerant). Text arrives in chunks of
 * strings or UTF-8 bytes, so a file never has to be held in memory as one
 * string. Problems that do not prevent reading (ragged rows, stray quotes,
 * duplicate headers) are recorded as input issues instead of stopping the
 * read, so data quality rules can report them.
 */
import { createUtf8Decoder } from './host.js';
import { DEFAULT_LIMITS, FORBIDDEN_INPUT_KEYS, InputError } from './input-json.js';
import type { DataRecord, Dataset, InputIssue, JsonValue } from './types.js';

/** Text in one piece or in chunks of strings or UTF-8 bytes. */
export type TextSource =
  string | Iterable<string | Uint8Array> | AsyncIterable<string | Uint8Array>;

export interface CsvOptions {
  /** Field separator, one character. Default `,`. */
  delimiter?: string;
  /**
   * Convert plain numbers (`42`, `-1.5`, `2e3`; not `007`) and `true` /
   * `false` to JSON numbers and booleans. Default false: every value stays
   * text, exactly as written.
   */
  inferTypes?: boolean;
  /** Maximum number of data rows. Default 5 000 000. */
  maxRecords?: number;
  /** Maximum characters in one field. Default 1 048 576. */
  maxFieldLength?: number;
  /** Maximum columns in one row. Default 10 000. */
  maxColumns?: number;
  /** Maximum issues recorded; further ones are counted. Default 1 000. */
  maxIssues?: number;
}

/** One parsed row with the line it starts on (1-based). */
export interface CsvRow {
  fields: string[];
  line: number;
}

const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;

async function* chunks(source: TextSource): AsyncGenerator<string> {
  if (typeof source === 'string') {
    yield source;
    return;
  }
  const decoder = createUtf8Decoder();
  let bytes = false;
  try {
    for await (const chunk of source as AsyncIterable<string | Uint8Array>) {
      if (typeof chunk === 'string') yield chunk;
      else {
        bytes = true;
        yield decoder.decode(chunk, { stream: true });
      }
    }
    if (bytes) yield decoder.decode();
  } catch (error) {
    if (error instanceof TypeError) throw new InputError('Input is not valid UTF-8');
    throw error;
  }
}

/**
 * Parses CSV rows from a text source, one at a time. Blank lines are
 * skipped. `onIssue` receives tolerated problems.
 */
export async function* parseCsvRows(
  source: TextSource,
  options: CsvOptions = {},
  onIssue: (issue: InputIssue) => void = () => undefined,
): AsyncGenerator<CsvRow> {
  const delimiter = options.delimiter ?? ',';
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === '\n' || delimiter === '\r') {
    throw new InputError('delimiter must be one character other than a quote or line break');
  }
  const maxField = options.maxFieldLength ?? 1_048_576;
  const maxColumns = options.maxColumns ?? 10_000;

  let fields: string[] = [];
  let field = '';
  let state: 'start' | 'unquoted' | 'quoted' | 'quote' = 'start';
  let line = 1;
  let rowLine = 1;
  let skipLf = false;
  let crInQuotes = false;
  let first = true;

  const pushField = (): void => {
    fields.push(field);
    field = '';
    if (fields.length > maxColumns)
      throw new InputError(`Row has more than ${maxColumns} columns`, rowLine);
  };
  const takeRow = (): CsvRow | undefined => {
    pushField();
    const row = fields;
    fields = [];
    state = 'start';
    const blank = row.length === 1 && row[0] === '';
    return blank ? undefined : { fields: row, line: rowLine };
  };
  const append = (c: string): void => {
    field += c;
    if (field.length > maxField)
      throw new InputError(`Field is longer than ${maxField} characters`, rowLine);
  };

  for await (let text of chunks(source)) {
    if (first && text.length > 0) {
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      first = false;
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      if (skipLf) {
        skipLf = false;
        if (c === '\n') continue;
      }
      if (state === 'quoted') {
        // Line breaks inside quotes are kept as written; "\r\n" counts as one line,
        // even when split across chunks.
        if (c === '"') state = 'quote';
        else {
          if (c === '\r' || (c === '\n' && !crInQuotes)) line++;
          append(c);
        }
        crInQuotes = c === '\r';
        continue;
      }
      if (state === 'quote') {
        if (c === '"') {
          append('"');
          state = 'quoted';
          continue;
        }
        if (c !== delimiter && c !== '\n' && c !== '\r') {
          onIssue({ code: 'text_after_quote', message: 'Text after a closing quote', line });
          append(c);
          state = 'unquoted';
          continue;
        }
        state = 'unquoted';
      }
      if (c === delimiter) {
        pushField();
        state = 'start';
      } else if (c === '\n' || c === '\r') {
        const row = takeRow();
        if (row !== undefined) yield row;
        line++;
        rowLine = line;
        if (c === '\r') skipLf = true;
      } else if (c === '"' && state === 'start') {
        state = 'quoted';
      } else {
        if (c === '"') {
          onIssue({
            code: 'quote_in_unquoted_field',
            message: 'Quote inside an unquoted field',
            line,
          });
        }
        append(c);
        state = 'unquoted';
      }
    }
  }
  if (state === 'quoted') {
    onIssue({ code: 'unterminated_quote', message: 'Quoted field is not closed', line: rowLine });
  }
  if (state !== 'start' || field !== '' || fields.length > 0) {
    const row = takeRow();
    if (row !== undefined) yield row;
  }
}

function inferValue(text: string): JsonValue {
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (NUMBER.test(text)) {
    const n = Number(text);
    const integerPart = text.replace(/^-/, '').split(/[.eE]/)[0] ?? '';
    if (Number.isFinite(n) && (integerPart.length < 16 || Number.isSafeInteger(n))) return n;
  }
  return text;
}

/**
 * Reads a CSV source into a dataset. The first row is the header. Records
 * are null-prototype frozen objects keyed by header name.
 */
export async function csvDataset(
  name: string,
  source: TextSource,
  options: CsvOptions = {},
): Promise<Dataset> {
  const maxRecords = options.maxRecords ?? DEFAULT_LIMITS.maxRecords;
  const maxIssues = options.maxIssues ?? 1_000;
  const issues: InputIssue[] = [];
  let dropped = 0;
  const addIssue = (issue: InputIssue): void => {
    if (issues.length < maxIssues) issues.push(issue);
    else dropped++;
  };

  let header: string[] | undefined;
  const records: DataRecord[] = [];
  for await (const row of parseCsvRows(source, options, addIssue)) {
    if (header === undefined) {
      header = makeHeader(row, addIssue);
      continue;
    }
    if (records.length >= maxRecords)
      throw new InputError(`Dataset has more than ${maxRecords} records`);
    const index = records.length;
    if (row.fields.length !== header.length) {
      addIssue({
        code: 'ragged_row',
        message: `Row has ${row.fields.length} fields; the header has ${header.length}`,
        line: row.line,
        record: index,
      });
    }
    const record = Object.create(null) as Record<string, JsonValue>;
    const count = Math.min(header.length, row.fields.length);
    for (let i = 0; i < count; i++) {
      const value = row.fields[i] as string;
      record[header[i] as string] = options.inferTypes === true ? inferValue(value) : value;
    }
    records.push(Object.freeze(record));
  }
  if (dropped > 0) {
    issues.push({
      code: 'issues_truncated',
      message: `${dropped} more input issues were not recorded`,
    });
  }
  return Object.freeze({
    name,
    records: Object.freeze(records),
    source: Object.freeze({
      format: 'csv',
      fields: Object.freeze([...(header ?? [])]),
      issues: Object.freeze(issues),
    }),
  });
}

function makeHeader(row: CsvRow, addIssue: (issue: InputIssue) => void): string[] {
  const seen = new Set<string>();
  return row.fields.map((raw, i) => {
    let name = raw.trim();
    if (FORBIDDEN_INPUT_KEYS.has(name))
      throw new InputError(`Forbidden column name "${name}"`, row.line);
    if (name !== raw) {
      addIssue({
        code: 'header_whitespace',
        message: `Column ${i + 1} name has surrounding spaces`,
        line: row.line,
      });
    }
    if (name === '') {
      name = `column_${i + 1}`;
      addIssue({
        code: 'empty_header',
        message: `Column ${i + 1} has no name; using "${name}"`,
        line: row.line,
      });
    }
    if (seen.has(name)) {
      let n = 2;
      while (seen.has(`${name}_${n}`)) n++;
      addIssue({
        code: 'duplicate_header',
        message: `Column name "${name}" is repeated; using "${name}_${n}"`,
        line: row.line,
      });
      name = `${name}_${n}`;
    }
    seen.add(name);
    return name;
  });
}
