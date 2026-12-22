/**
 * The `worldcheck` command line.
 *
 * `main(argv, io)` runs one command and returns its exit code; it never
 * calls `process.exit`, so it can be tested and embedded. Exit codes:
 *
 *   0  the run finished and nothing reached the `--fail-on` threshold
 *   1  findings reached the threshold, or verification failed
 *   2  usage, configuration or input error (nothing was evaluated)
 *   3  unexpected internal error
 */
import {
  appendFileSync,
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  ENGINE_VERSION,
  Engine,
  InputError,
  MAX_RULE_TIMEOUT_MS,
  RuleRegistry,
  csvDataset,
  formatReport,
  isIsoDate,
  jsonDataset,
  parseJson,
  type Dataset,
  type EvaluationContext,
  type EvaluationReport,
  type JsonObject,
  type JsonValue,
  type Rule,
} from '@worldcheck/core';
import { registerIntegrity } from '@worldcheck/integrity';
import {
  BUILTIN_PACK_IDS,
  PackError,
  loadBuiltinPack,
  registerPack,
  withPackPins,
  type LoadedPack,
} from '@worldcheck/packs';
import { loadPackDirectory } from '@worldcheck/packs/node';
import { registerPrivacy } from '@worldcheck/privacy';
import { registerQuality } from '@worldcheck/quality';
import {
  createAuditRecord,
  formatReportHtml,
  verifyAuditChain,
  verifyAuditRecord,
  type AuditRecord,
} from '@worldcheck/report';
import { CLI_VERSION } from './version.js';
import {
  CONFIG_FILE_NAME,
  FAIL_ON,
  REPORT_FORMATS,
  STARTER_CONFIG,
  UsageError,
  loadConfig,
  readJsonFile,
  type DatasetConfig,
  type FailOn,
  type ReportFormat,
  type WorldCheckConfig,
} from './config.js';

export interface CliIo {
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

export const EXIT = { ok: 0, findings: 1, usage: 2, internal: 3 } as const;

export const HELP = `worldcheck ${CLI_VERSION} (engine ${ENGINE_VERSION}): checks data against quality, privacy, integrity and
jurisdiction rules, and writes explainable reports.

Results are technical evaluations, not legal advice or certification.

Usage:
  worldcheck init                         write a starter ${CONFIG_FILE_NAME}
  worldcheck validate [files...]          check config, rules, packs and input files; evaluate nothing
  worldcheck check [files...]             run the quality, privacy and integrity rules
  worldcheck evaluate -j <code> [files...]  run the rule packs for a jurisdiction (EU, DZ, US-CA, BR)
  worldcheck report <report.json>         turn a saved JSON report into text or HTML
  worldcheck verify <report.json> --audit-log <file>   check a report against its audit record
  worldcheck rules                        list the rules that check and evaluate would use

A file is "path" or "name=path"; .csv, .tsv and .json are read. Without files, the
"datasets" of the config file are used.

Options:
  -c, --config <file>        config file (default: ./${CONFIG_FILE_NAME} if present)
  -d, --domain <name>        check: only this domain (repeatable): quality, privacy, integrity
  -j, --jurisdiction <code>  evaluate: jurisdiction code (repeatable)
      --rules <file>         extra declarative rules, a JSON file (repeatable)
      --pack <folder>        extra rule pack folder (repeatable)
      --facts <file>         facts about the organization, a JSON object
      --as-of <YYYY-MM-DD>   reference date
      --include-draft        also run rules that are still drafts (all jurisdiction packs are)
  -f, --format <fmt>         text, json or html (default: from --out, else text)
  -o, --out <file>           write the report to a file instead of the terminal
      --title <text>         HTML report title
      --audit-log <file>     append a chained audit record (JSON Lines) for this report
      --fail-on <level>      fail (default), review (fail or review required) or never
      --timeout <ms>         time limit per rule (default 60000, at most 600000)
      --records-path <path>  JSON input: where the records are, e.g. data.customers
      --delimiter <char>     CSV input: field separator
      --infer-types          CSV input: read numbers and true/false as values
      --force                init: overwrite an existing config
  -h, --help                 show this help
  -v, --version              show the version

Exit codes: 0 ok, 1 findings reached --fail-on (or verify failed), 2 usage or input error,
3 internal error. Set SOURCE_DATE_EPOCH to fix the report timestamp.
`;

const OPTIONS = {
  config: { type: 'string', short: 'c' },
  domain: { type: 'string', short: 'd', multiple: true },
  jurisdiction: { type: 'string', short: 'j', multiple: true },
  rules: { type: 'string', multiple: true },
  pack: { type: 'string', multiple: true },
  facts: { type: 'string' },
  'as-of': { type: 'string' },
  'include-draft': { type: 'boolean' },
  format: { type: 'string', short: 'f' },
  out: { type: 'string', short: 'o' },
  title: { type: 'string' },
  'audit-log': { type: 'string' },
  'fail-on': { type: 'string' },
  timeout: { type: 'string' },
  'records-path': { type: 'string' },
  delimiter: { type: 'string' },
  'infer-types': { type: 'boolean' },
  force: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

type Flags = ReturnType<typeof parseFlags>['values'];

function parseFlags(argv: readonly string[]) {
  try {
    return parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : 'invalid arguments');
  }
}

const COMMANDS = ['init', 'validate', 'check', 'evaluate', 'report', 'verify', 'rules'] as const;
type Command = (typeof COMMANDS)[number];

/**
 * Runs one command. Never throws; returns the exit code.
 * @experimental May change in a minor release; see the API stability guide.
 */
export async function main(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    const { values: flags, positionals } = parseFlags(argv);
    if (flags.version === true) {
      io.stdout(`${CLI_VERSION}\nengine @worldcheck/core ${ENGINE_VERSION}\n`);
      return EXIT.ok;
    }
    const [command, ...rest] = positionals;
    if (flags.help === true || command === undefined || command === 'help') {
      io.stdout(HELP);
      return command === undefined && flags.help !== true ? EXIT.usage : EXIT.ok;
    }
    if (!(COMMANDS as readonly string[]).includes(command)) {
      throw new UsageError(`Unknown command "${command}". Run "worldcheck --help".`);
    }
    return await run(command as Command, rest, flags, io);
  } catch (error) {
    if (error instanceof UsageError || error instanceof InputError || error instanceof PackError) {
      io.stderr(`worldcheck: ${error.message}\n`);
      if (error instanceof PackError) for (const p of error.problems) io.stderr(`  - ${p}\n`);
      return EXIT.usage;
    }
    if (isFileError(error)) {
      io.stderr(`worldcheck: ${error.message}\n`);
      return EXIT.usage;
    }
    io.stderr(
      `worldcheck: internal error: ${error instanceof Error ? error.message : 'unknown'}\n`,
    );
    return EXIT.internal;
  }
}

/** Node file-system errors (missing file, no permission, …) are the user's to fix. */
function isFileError(error: unknown): error is Error & { code: string } {
  if (!(error instanceof Error)) return false;
  const code: unknown = (error as unknown as { code?: unknown }).code;
  return typeof code === 'string' && /^E[A-Z]+$/.test(code);
}

async function run(command: Command, args: string[], flags: Flags, io: CliIo): Promise<number> {
  if (command === 'init') return init(flags, io);
  if (command === 'report') return reportCommand(args, flags, io);
  if (command === 'verify') return verifyCommand(args, flags, io);

  const { config, path: configPath } = loadConfig(io.cwd, flags.config);
  const settings = merge(config, flags, io.cwd);
  if (configPath !== undefined && command !== 'rules') io.stderr(`Using ${configPath}\n`);

  const packs = await loadPacks(command, settings);
  const engine = buildEngine(settings, packs, io);
  const selector = selection(command, settings, packs);

  if (command === 'rules') return listRules(engine, selector, packs, io);

  const specs =
    args.length > 0 ? args.map((a) => datasetFromArg(a, io.cwd, flags)) : (settings.datasets ?? []);
  if (specs.length === 0) {
    throw new UsageError(
      `No input files. Give files, for example "worldcheck ${command} customers.csv", or list "datasets" in ${CONFIG_FILE_NAME}.`,
    );
  }
  const datasets = await loadDatasets(specs);

  if (command === 'validate') return validate(datasets, engine, selector, settings, io);

  const context = buildContext(command, settings, packs);
  const report = await engine.evaluate({ datasets }, context, {
    ...selector,
    includeDraft: settings.includeDraft ?? false,
  });
  return emit(report, settings, packs, io);
}

interface Settings extends WorldCheckConfig {
  format?: ReportFormat;
  out?: string;
  title?: string;
}

function merge(config: WorldCheckConfig, flags: Flags, cwd: string): Settings {
  const s: Settings = { ...config };
  const path = (p: string): string => resolve(cwd, p);
  if (flags.domain !== undefined) s.domains = flags.domain;
  if (flags.jurisdiction !== undefined)
    s.jurisdictions = flags.jurisdiction.map((j) => j.toUpperCase());
  if (flags.rules !== undefined) s.rules = [...(config.rules ?? []), ...flags.rules.map(path)];
  if (flags.pack !== undefined) s.packs = [...(config.packs ?? []), ...flags.pack.map(path)];
  if (flags.facts !== undefined) s.facts = path(flags.facts);
  if (flags['as-of'] !== undefined) s.asOf = flags['as-of'];
  if (flags['include-draft'] === true) s.includeDraft = true;
  if (flags['audit-log'] !== undefined) s.auditLog = path(flags['audit-log']);
  if (flags['fail-on'] !== undefined) {
    if (!(FAIL_ON as readonly string[]).includes(flags['fail-on'])) {
      throw new UsageError(`--fail-on must be one of ${FAIL_ON.join(', ')}`);
    }
    s.failOn = flags['fail-on'] as FailOn;
  }
  if (flags.timeout !== undefined) {
    const ms = Number(flags.timeout);
    if (!Number.isInteger(ms) || ms < 1 || ms > MAX_RULE_TIMEOUT_MS) {
      throw new UsageError(
        `--timeout must be a whole number of milliseconds from 1 to ${MAX_RULE_TIMEOUT_MS}`,
      );
    }
    s.ruleTimeoutMs = ms;
  }
  const out = flags.out !== undefined ? path(flags.out) : config.report?.out;
  if (out !== undefined) s.out = out;
  const format =
    flags.format ?? config.report?.format ?? (out === undefined ? undefined : formatFromPath(out));
  if (format !== undefined) {
    if (!(REPORT_FORMATS as readonly string[]).includes(format)) {
      throw new UsageError(`--format must be one of ${REPORT_FORMATS.join(', ')}`);
    }
    s.format = format as ReportFormat;
  }
  const title = flags.title ?? config.report?.title;
  if (title !== undefined) s.title = title;
  if (s.asOf !== undefined && !isIsoDate(s.asOf))
    throw new UsageError('--as-of must be a date, YYYY-MM-DD');
  return s;
}

function formatFromPath(path: string): ReportFormat {
  const ext = extname(path).toLowerCase();
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.json') return 'json';
  return 'text';
}

function datasetFromArg(arg: string, cwd: string, flags: Flags): DatasetConfig {
  const eq = arg.indexOf('=');
  // "name=path", but not a Windows drive path such as C:\x=y.csv
  const named = eq > 0 && /^[A-Za-z_][\w.-]*$/.test(arg.slice(0, eq));
  const spec: DatasetConfig = {
    path: resolve(cwd, named ? arg.slice(eq + 1) : arg),
  };
  if (named) spec.name = arg.slice(0, eq);
  if (flags['records-path'] !== undefined) spec.recordsPath = flags['records-path'];
  if (flags.delimiter !== undefined) spec.delimiter = flags.delimiter;
  if (flags['infer-types'] === true) spec.inferTypes = true;
  return spec;
}

async function loadDatasets(specs: readonly DatasetConfig[]): Promise<Dataset[]> {
  const datasets: Dataset[] = [];
  const names = new Set<string>();
  for (const spec of specs) {
    const ext = extname(spec.path).toLowerCase();
    const name = spec.name ?? basename(spec.path, extname(spec.path));
    if (names.has(name))
      throw new UsageError(`Two datasets are named "${name}"; name them with name=path`);
    names.add(name);
    if (!existsSync(spec.path) || !statSync(spec.path).isFile()) {
      throw new UsageError(`Input file ${spec.path} does not exist`);
    }
    const format =
      spec.format ??
      (ext === '.json' ? 'json' : ext === '.csv' || ext === '.tsv' ? 'csv' : undefined);
    if (format === undefined) {
      throw new UsageError(
        `Cannot tell the format of ${spec.path}; use a .csv, .tsv or .json file, or set "format"`,
      );
    }
    if (format === 'json') {
      const options = spec.recordsPath === undefined ? {} : { recordsPath: spec.recordsPath };
      datasets.push(jsonDataset(name, readJsonFile(spec.path, 'Input file'), options));
    } else {
      const delimiter = spec.delimiter ?? (ext === '.tsv' ? '\t' : undefined);
      datasets.push(
        await csvDataset(name, createReadStream(spec.path, { encoding: 'utf8' }), {
          ...(delimiter === undefined ? {} : { delimiter }),
          ...(spec.inferTypes === true ? { inferTypes: true } : {}),
        }),
      );
    }
  }
  return datasets;
}

async function loadPacks(command: Command, s: Settings): Promise<LoadedPack[]> {
  // check runs the built-in domain rules and the user's own rules, never packs.
  if (command === 'check') return [];
  const packs: LoadedPack[] = [];
  const wanted = s.jurisdictions === undefined ? undefined : new Set(s.jurisdictions);
  if (command === 'evaluate' || wanted !== undefined) {
    const builtin = BUILTIN_PACK_IDS.map((id) => loadBuiltinPack(id));
    // Only the packs that cover a requested jurisdiction take part.
    packs.push(
      ...builtin.filter(
        (p) => wanted === undefined || p.manifest.jurisdictions.some((j) => wanted.has(j)),
      ),
    );
    if (
      command === 'evaluate' &&
      wanted !== undefined &&
      packs.length === 0 &&
      (s.packs ?? []).length === 0
    ) {
      const known = [...new Set(builtin.flatMap((p) => p.manifest.jurisdictions))].sort();
      throw new UsageError(
        `No rule pack covers ${[...wanted].join(', ')}. Built-in packs cover: ${known.join(', ')}. Add your own with --pack.`,
      );
    }
  }
  for (const dir of s.packs ?? []) packs.push(await loadPackDirectory(dir));
  checkPackPins(packs, s.packPins);
  return packs;
}

/**
 * Refuses the run when a loaded pack differs from its pin. A pin for a pack
 * that this run does not load is ignored, so one config can lock every pack.
 */
function checkPackPins(packs: readonly LoadedPack[], pins: Settings['packPins']): void {
  if (pins === undefined) return;
  const problems: string[] = [];
  for (const pack of packs) {
    const id = pack.manifest.id;
    const pin = Object.prototype.hasOwnProperty.call(pins, id) ? pins[id] : undefined;
    if (pin === undefined) continue;
    if (pin.version !== undefined && pin.version !== pack.manifest.version) {
      problems.push(
        `${id}: pinned to version ${pin.version}, but ${pack.manifest.version} is loaded`,
      );
    }
    if (pin.digest !== undefined && pin.digest !== pack.digest) {
      problems.push(`${id}: pinned to digest ${pin.digest}, but the pack hashes to ${pack.digest}`);
    }
  }
  if (problems.length > 0) {
    throw new UsageError(
      `Rule pack pins do not match (packPins in the config):\n  - ${problems.join('\n  - ')}`,
    );
  }
}

/**
 * The CLI checks whole files, often large ones, so rules get more time than
 * the library's 10 s default. Built-in rules check their time limit as they
 * go, so a higher limit cannot leave a run stuck.
 */
const DEFAULT_RULE_TIMEOUT_MS = 60_000;

function buildEngine(s: Settings, packs: readonly LoadedPack[], io: CliIo): Engine {
  const clock = clockFrom(io.env);
  const engine = new Engine({
    registry: new RuleRegistry(),
    ...(clock === undefined ? {} : { clock }),
    defaultTimeoutMs: s.ruleTimeoutMs ?? DEFAULT_RULE_TIMEOUT_MS,
  });
  // The privacy package also provides the personal-data check type that packs use.
  registerPrivacy(engine);
  registerQuality(engine, s.quality ?? {});
  registerIntegrity(engine);
  for (const pack of packs) registerPack(engine, pack);
  for (const file of s.rules ?? []) {
    const value = readJsonFile(file, 'Rules file');
    const list = Array.isArray(value) ? value : [value];
    try {
      engine.registry.registerAll(list as unknown as Rule[]);
    } catch (error) {
      throw new UsageError(
        `Rules file ${file}: ${error instanceof Error ? error.message : 'invalid rule'}`,
      );
    }
  }
  return engine;
}

interface Selector {
  domains?: string[];
  tags?: string[];
}

function selection(command: Command, s: Settings, packs: readonly LoadedPack[]): Selector {
  const packTags = packs.map((p) => `pack:${p.manifest.id}`);
  if (command === 'evaluate') {
    if (s.jurisdictions === undefined || s.jurisdictions.length === 0) {
      throw new UsageError(
        'evaluate needs a jurisdiction, for example "-j EU" (EU, DZ, US-CA, BR)',
      );
    }
    return { tags: packTags };
  }
  if (command === 'check') return s.domains === undefined ? {} : { domains: s.domains };
  // validate and rules: everything the other commands could run.
  return s.domains === undefined ? {} : { domains: s.domains };
}

function clockFrom(env: CliIo['env']): (() => Date) | undefined {
  const epoch = env['SOURCE_DATE_EPOCH'];
  if (epoch === undefined || epoch === '') return undefined;
  if (!/^\d{1,12}$/.test(epoch))
    throw new UsageError('SOURCE_DATE_EPOCH must be whole seconds since 1970');
  const date = new Date(Number(epoch) * 1000);
  return () => date;
}

function buildContext(
  command: Command,
  s: Settings,
  packs: readonly LoadedPack[],
): EvaluationContext {
  let facts: JsonObject | undefined;
  if (typeof s.facts === 'string') {
    const value = readJsonFile(s.facts, 'Facts file');
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new UsageError(`Facts file ${s.facts} must hold a JSON object`);
    }
    facts = value;
  } else facts = s.facts;
  const context: EvaluationContext = {};
  if (s.jurisdictions !== undefined && (command === 'evaluate' || s.jurisdictions.length > 0)) {
    context.jurisdictions = s.jurisdictions;
  }
  if (facts !== undefined) context.facts = facts;
  if (s.industry !== undefined) context.industry = s.industry;
  if (s.purpose !== undefined) context.purpose = s.purpose;
  if (s.asOf !== undefined) context.asOf = s.asOf;
  return packs.length > 0 ? withPackPins(context, packs) : context;
}

function render(report: EvaluationReport, format: ReportFormat, title?: string): string {
  if (format === 'json') return `${JSON.stringify(report, null, 2)}\n`;
  if (format === 'html') return formatReportHtml(report, title === undefined ? {} : { title });
  return `${formatReport(report)}\n`;
}

function exitFor(report: EvaluationReport, failOn: FailOn): number {
  if (failOn === 'never') return EXIT.ok;
  if (report.status === 'fail') return EXIT.findings;
  if (
    failOn === 'review' &&
    (report.status === 'review_required' || report.status === 'not_assessed')
  ) {
    return EXIT.findings;
  }
  return EXIT.ok;
}

function emit(
  report: EvaluationReport,
  s: Settings,
  packs: readonly LoadedPack[],
  io: CliIo,
): number {
  const format = s.format ?? 'text';
  const text = render(report, format, s.title);
  if (s.out === undefined) io.stdout(text);
  else {
    writeFileSync(s.out, text, 'utf8');
    const o = report.summary.outcomes;
    io.stdout(
      `Report written to ${s.out}\nStatus: ${report.status} (${o.fail} failed, ${o.unknown} unknown, ${o.not_assessed} not assessed, ${o.pass} passed, ${o.not_applicable} not applicable)\n`,
    );
  }
  if (s.auditLog !== undefined) {
    const previous = readAuditLog(s.auditLog, false).at(-1);
    const packDigests = Object.fromEntries(packs.map((p) => [p.manifest.id, p.digest]));
    const record = createAuditRecord(
      report,
      previous === undefined ? { packDigests } : { packDigests, previous },
    );
    appendFileSync(s.auditLog, `${JSON.stringify(record)}\n`, 'utf8');
    io.stderr(`Audit record ${record.recordHash} appended to ${s.auditLog}\n`);
  }
  if (format !== 'text' || s.out !== undefined) {
    const draft = report.findings.some(
      (f) =>
        f.lifecycle === 'draft' &&
        f.outcome !== 'not_applicable' &&
        f.reason?.code !== 'excluded_draft',
    );
    if (draft) io.stderr('Note: some results come from draft rules that have not been reviewed.\n');
  }
  const excluded = report.findings.filter((f) => f.reason?.code === 'excluded_draft').length;
  if (excluded > 0 && s.includeDraft !== true) {
    io.stderr(
      `Note: ${excluded} draft rule(s) were not run. Add --include-draft to run them; their results are a starting point for review.\n`,
    );
  }
  return exitFor(report, s.failOn ?? 'fail');
}

function readAuditLog(path: string, mustExist: boolean): AuditRecord[] {
  if (!existsSync(path)) {
    if (mustExist) throw new UsageError(`Audit log ${path} does not exist`);
    return [];
  }
  const lines = readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '');
  return lines.map((line, i) => {
    try {
      return parseJson(line) as unknown as AuditRecord;
    } catch {
      throw new UsageError(`Audit log ${path}: line ${i + 1} is not valid JSON`);
    }
  });
}

function validate(
  datasets: readonly Dataset[],
  engine: Engine,
  selector: Selector,
  s: Settings,
  io: CliIo,
): number {
  const rules = engine.registry.select(selector);
  io.stdout('Configuration, rules and input files are valid.\n');
  for (const d of datasets) {
    const issues = d.source?.issues ?? [];
    const fields = d.source?.fields?.length;
    io.stdout(
      `  ${d.name}: ${d.records.length} record(s)${fields === undefined ? '' : `, ${fields} column(s)`}${issues.length === 0 ? '' : `, ${issues.length} input problem(s)`}\n`,
    );
    for (const issue of issues.slice(0, 10)) {
      io.stdout(
        `    - ${issue.line === undefined ? '' : `line ${issue.line}: `}${issue.message}\n`,
      );
    }
  }
  const draft = rules.filter((r) => r.status === 'draft').length;
  io.stdout(`  ${rules.length} rule(s) available${draft > 0 ? `, ${draft} of them draft` : ''}\n`);
  if (s.jurisdictions !== undefined) io.stdout(`  jurisdictions: ${s.jurisdictions.join(', ')}\n`);
  return EXIT.ok;
}

function listRules(
  engine: Engine,
  selector: Selector,
  packs: readonly LoadedPack[],
  io: CliIo,
): number {
  // The check rules, plus the packs for the requested jurisdictions (loadPacks
  // has already picked those).
  const rules = engine.registry.select(selector);
  const width = Math.max(4, ...rules.map((r) => r.id.length));
  io.stdout(`${'RULE'.padEnd(width)}  DOMAIN      STATUS    TITLE\n`);
  for (const r of rules) {
    io.stdout(`${r.id.padEnd(width)}  ${r.domain.padEnd(10)}  ${r.status.padEnd(8)}  ${r.title}\n`);
  }
  io.stdout(`${rules.length} rule(s)\n`);
  if (packs.length > 0) {
    // Version and digest are what packPins in the config lock.
    io.stdout('\nPACK  VERSION  STATUS  DIGEST\n');
    for (const p of packs) {
      io.stdout(`${p.manifest.id}  ${p.manifest.version}  ${p.manifest.status}  ${p.digest}\n`);
    }
  }
  return EXIT.ok;
}

function readReport(path: string): EvaluationReport {
  const value: JsonValue = readJsonFile(path, 'Report file');
  const ok =
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value['schemaVersion'] === 'string' &&
    Array.isArray(value['findings']) &&
    typeof value['status'] === 'string' &&
    typeof value['summary'] === 'object';
  if (!ok) throw new UsageError(`${path} is not a WorldCheck JSON report`);
  return value as unknown as EvaluationReport;
}

function reportCommand(args: string[], flags: Flags, io: CliIo): number {
  const [file, ...extra] = args;
  if (file === undefined || extra.length > 0) {
    throw new UsageError(
      'report takes one file: worldcheck report <report.json> --format html -o report.html',
    );
  }
  const report = readReport(resolve(io.cwd, file));
  const out = flags.out === undefined ? undefined : resolve(io.cwd, flags.out);
  const format = flags.format ?? (out === undefined ? 'text' : formatFromPath(out));
  if (!(REPORT_FORMATS as readonly string[]).includes(format)) {
    throw new UsageError(`--format must be one of ${REPORT_FORMATS.join(', ')}`);
  }
  const text = render(report, format as ReportFormat, flags.title);
  if (out === undefined) io.stdout(text);
  else {
    writeFileSync(out, text, 'utf8');
    io.stdout(`Report written to ${out}\n`);
  }
  return EXIT.ok;
}

function verifyCommand(args: string[], flags: Flags, io: CliIo): number {
  if (flags['audit-log'] === undefined) {
    throw new UsageError(
      'verify needs --audit-log <file>: worldcheck verify report.json --audit-log audit.jsonl',
    );
  }
  if (args.length > 1) throw new UsageError('verify takes at most one report file');
  const records = readAuditLog(resolve(io.cwd, flags['audit-log']), true);
  const problems = verifyAuditChain(records).problems;
  const file = args[0];
  if (file !== undefined) {
    const report = readReport(resolve(io.cwd, file));
    const { reportHash } = createAuditRecord(report);
    const record = records.find((r) => r.reportHash === reportHash);
    if (record === undefined) {
      problems.push(
        'no audit record matches this report: it was changed after the record was made, or never recorded',
      );
    } else problems.push(...verifyAuditRecord(record, report).problems);
  }
  if (problems.length > 0) {
    io.stdout(`Verification FAILED:\n${problems.map((p) => `  - ${p}\n`).join('')}`);
    return EXIT.findings;
  }
  io.stdout(
    `Verified: ${records.length} audit record(s) intact and chained${file === undefined ? '' : '; the report matches its record'}.\n` +
      'This shows the report was not changed since it was recorded. It does not show that the input data is true or that any law is complied with.\n',
  );
  return EXIT.ok;
}

function init(flags: Flags, io: CliIo): number {
  const path = resolve(io.cwd, flags.config ?? CONFIG_FILE_NAME);
  if (existsSync(path) && flags.force !== true) {
    throw new UsageError(`${path} already exists; add --force to overwrite it`);
  }
  if (!existsSync(dirname(path))) throw new UsageError(`Folder ${dirname(path)} does not exist`);
  writeFileSync(path, STARTER_CONFIG, 'utf8');
  io.stdout(
    `Wrote ${path}\nEdit "datasets" to point at your files, then run:\n  worldcheck validate\n  worldcheck check\n`,
  );
  return EXIT.ok;
}
