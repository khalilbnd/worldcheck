import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { CONFIG_FILE_NAME, EXIT, main, parseConfig, type CliIo } from '../src/index.js';

const EXAMPLES = resolve(import.meta.dirname, '../../../examples');
const CUSTOMERS = join(EXAMPLES, 'customers-orders/customers.csv');
const ORDERS = join(EXAMPLES, 'customers-orders/orders.csv');
const FACTS = join(EXAMPLES, 'jurisdictions/facts.json');
const EPOCH = '1798448400'; // 2026-12-28T09:00:00Z

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'worldcheck-cli-'));
});

async function cli(args: string[], env: Record<string, string> = { SOURCE_DATE_EPOCH: EPOCH }) {
  let out = '';
  let err = '';
  const io: CliIo = {
    cwd: dir,
    env,
    stdout: (t) => (out += t),
    stderr: (t) => (err += t),
  };
  const code = await main(args, io);
  return { code, out, err };
}

const write = (name: string, text: string): string => {
  const path = join(dir, name);
  writeFileSync(path, text, 'utf8');
  return path;
};

describe('basics', () => {
  it('prints help and version', async () => {
    expect((await cli(['--help'])).out).toContain('worldcheck evaluate -j <code>');
    expect((await cli(['help'])).code).toBe(EXIT.ok);
    const none = await cli([]);
    expect(none.code).toBe(EXIT.usage);
    expect(none.out).toContain('Usage:');
    const pkg = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8'),
    ) as {
      version: string;
    };
    expect((await cli(['-v'])).out).toMatch(
      new RegExp(`^${pkg.version.replace(/\./g, '\\.')}\nengine @worldcheck/core \\d`),
    );
  });

  it('rejects unknown commands and flags with exit 2', async () => {
    const unknown = await cli(['frobnicate']);
    expect(unknown).toMatchObject({ code: EXIT.usage });
    expect(unknown.err).toContain('Unknown command "frobnicate"');
    expect((await cli(['check', '--nope'])).code).toBe(EXIT.usage);
    expect((await cli(['check', CUSTOMERS, '--fail-on', 'maybe'])).err).toContain(
      '--fail-on must be one of',
    );
    expect((await cli(['check', CUSTOMERS, '-f', 'pdf'])).err).toContain('--format must be one of');
    expect((await cli(['check', CUSTOMERS, '--as-of', '21/12/2026'])).err).toContain(
      '--as-of must be a date',
    );
    expect((await cli(['check', CUSTOMERS], { SOURCE_DATE_EPOCH: 'soon' })).err).toContain(
      'SOURCE_DATE_EPOCH must be whole seconds',
    );
  });
});

describe('init and config', () => {
  it('writes a starter config once', async () => {
    const first = await cli(['init']);
    expect(first.code).toBe(EXIT.ok);
    const text = readFileSync(join(dir, CONFIG_FILE_NAME), 'utf8');
    expect(JSON.parse(text)).toMatchObject({ failOn: 'fail' });
    expect((await cli(['init'])).err).toContain('already exists');
    expect((await cli(['init', '--force'])).code).toBe(EXIT.ok);
    expect((await cli(['init', '-c', 'missing/x.json'])).err).toContain('does not exist');
  });

  it('reports every config problem at once', () => {
    expect(() =>
      parseConfig(
        {
          datasets: [{ path: 'a.csv', format: 'xml', extra: 1 }, 'x', { name: 'n' }, { path: 3 }],
          domains: 'quality',
          includeDraft: 'yes',
          facts: 3,
          industry: '',
          report: { format: 'pdf', colour: 'red' },
          failOn: 'sometimes',
          quality: { missingValueThreshold: 2, other: true },
          typo: true,
        },
        dir,
      ),
    ).toThrow(
      /unknown key "typo"[\s\S]*unknown key "extra" in datasets\[0\][\s\S]*"datasets\[0\]\.format" must be one of csv, json[\s\S]*datasets\[1\] must be an object[\s\S]*datasets\[2\] needs a "path"[\s\S]*"datasets\[3\]\.path" must be a non-empty string[\s\S]*"domains" must be a list[\s\S]*"includeDraft" must be true or false[\s\S]*"facts" must be an object[\s\S]*"industry" must be a non-empty string[\s\S]*unknown key "colour" in report[\s\S]*"report\.format"[\s\S]*"failOn"[\s\S]*unknown key "other" in quality[\s\S]*missingValueThreshold/,
    );
    expect(() => parseConfig([], dir)).toThrow('must be a JSON object');
    expect(() => parseConfig({ datasets: {}, report: 1, quality: 1 }, dir)).toThrow(
      /"datasets" must be a list[\s\S]*"report" must be an object[\s\S]*"quality" must be an object/,
    );
  });

  it('resolves config paths against the config folder', () => {
    const config = parseConfig(
      {
        datasets: [
          {
            name: 'c',
            path: 'data/c.json',
            format: 'json',
            recordsPath: 'items',
            delimiter: ';',
            inferTypes: true,
          },
        ],
        rules: ['rules.json'],
        packs: ['packs/mine'],
        facts: 'facts.json',
        auditLog: 'audit.jsonl',
        report: { out: 'r.html', format: 'html', title: 'T' },
        quality: { missingValueThreshold: 0.5 },
        industry: 'retail',
        purpose: 'crm',
        asOf: '2026-12-01',
      },
      dir,
    );
    expect(config.datasets?.[0]).toEqual({
      name: 'c',
      path: join(dir, 'data/c.json'),
      format: 'json',
      recordsPath: 'items',
      delimiter: ';',
      inferTypes: true,
    });
    expect(config.rules).toEqual([join(dir, 'rules.json')]);
    expect(config.facts).toBe(join(dir, 'facts.json'));
    expect(config.report).toEqual({ out: join(dir, 'r.html'), format: 'html', title: 'T' });
    expect(parseConfig({ facts: { a: 1 } }, dir).facts).toEqual({ a: 1 });
  });

  it('uses the config file in the working folder', async () => {
    write(
      CONFIG_FILE_NAME,
      JSON.stringify({
        datasets: [{ name: 'customers', path: CUSTOMERS }],
        domains: ['privacy'],
        report: { out: 'out.json' },
        failOn: 'never',
      }),
    );
    const run = await cli(['check']);
    expect(run.code).toBe(EXIT.ok);
    expect(run.err).toContain(`Using ${join(dir, CONFIG_FILE_NAME)}`);
    const report = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) as {
      findings: { domain: string }[];
    };
    expect(new Set(report.findings.map((f) => f.domain))).toEqual(new Set(['privacy']));
    write('bad.json', '{ nope');
    expect((await cli(['check', '-c', 'bad.json'])).err).toContain('is not valid JSON');
    expect((await cli(['check', '-c', 'none.json'])).err).toContain('does not exist');
  });
});

describe('validate', () => {
  it('summarizes inputs and rules without evaluating', async () => {
    const run = await cli(['validate', CUSTOMERS, `orders=${ORDERS}`]);
    expect(run.code).toBe(EXIT.ok);
    expect(run.out).toContain('customers: 6 record(s), 12 column(s)');
    expect(run.out).toContain('orders: 6 record(s)');
    expect(run.out).toMatch(/\d+ rule\(s\) available/);
    const dz = await cli(['validate', CUSTOMERS, '-j', 'DZ']);
    expect(dz.out).toContain('8 of them draft');
    expect(dz.out).toContain('jurisdictions: DZ');
  });

  it('lists input problems and refuses unusable inputs', async () => {
    write('ragged.csv', 'a,b\n1,2,3\n');
    const ragged = await cli(['validate', 'ragged.csv']);
    expect(ragged.out).toContain('1 input problem(s)');
    expect(ragged.out).toContain('line 2: Row has 3 fields');
    expect((await cli(['validate'])).err).toContain('No input files');
    expect((await cli(['validate', 'missing.csv'])).err).toContain('does not exist');
    write('data.xml', '<x/>');
    expect((await cli(['validate', 'data.xml'])).err).toContain('Cannot tell the format');
    expect((await cli(['validate', CUSTOMERS, CUSTOMERS])).err).toContain(
      'Two datasets are named "customers"',
    );
    write('proto.json', '[{"__proto__": {"x": 1}}]');
    const proto = await cli(['validate', 'proto.json']);
    expect(proto.code).toBe(EXIT.usage);
    write('bad.json', '[1, 2');
    expect((await cli(['validate', 'bad.json'])).err).toContain('is not valid JSON');
  });

  it('reads JSON with a records path, TSV and typed CSV', async () => {
    write('doc.json', JSON.stringify({ data: { items: [{ id: 1 }, { id: 2 }] } }));
    expect((await cli(['validate', 'doc.json', '--records-path', 'data.items'])).out).toContain(
      'doc: 2 record(s)',
    );
    write('t.tsv', 'a\tb\n1\t2\n');
    expect((await cli(['validate', 't.tsv'])).out).toContain('t: 1 record(s), 2 column(s)');
    write('s.csv', 'a;b\n1;2\n');
    expect((await cli(['validate', 's.csv', '--delimiter', ';', '--infer-types'])).out).toContain(
      's: 1 record(s), 2 column(s)',
    );
  });

  it('refuses bad rule files and packs', async () => {
    write('rules.json', JSON.stringify([{ id: 'Bad Id' }]));
    expect((await cli(['validate', CUSTOMERS, '--rules', 'rules.json'])).err).toContain(
      'Rules file',
    );
    const pack = await cli(['validate', CUSTOMERS, '--pack', dir]);
    expect(pack.code).toBe(EXIT.usage);
    expect(pack.err).toContain('pack.json');
    write('pack.json', '{}');
    const invalid = await cli(['validate', CUSTOMERS, '--pack', dir]);
    expect(invalid.code).toBe(EXIT.usage);
    expect(invalid.err).toMatch(/\n {2}- /);
    expect((await cli(['check', CUSTOMERS, '-o', join(dir, 'no/such/dir/r.json')])).code).toBe(
      EXIT.usage,
    );
  });
});

describe('check', () => {
  it('prints a text report and exits 1 on failures', async () => {
    const run = await cli(['check', CUSTOMERS, ORDERS]);
    expect(run.code).toBe(EXIT.findings);
    expect(run.out).toContain('WorldCheck report: FAIL');
    expect(run.out.replace(/\s+/g, ' ')).toContain('not legal advice');
    expect(run.out).not.toContain('4111111111111111');
    expect(run.out).not.toMatch(/@example\.(com|org)/);
  });

  it('filters by domain and honours --fail-on', async () => {
    const integrity = await cli(['check', CUSTOMERS, ORDERS, '-d', 'integrity', '-f', 'json']);
    const report = JSON.parse(integrity.out) as { findings: { domain: string }[] };
    expect(new Set(report.findings.map((f) => f.domain))).toEqual(new Set(['integrity']));
    expect((await cli(['check', CUSTOMERS, '--fail-on', 'never'])).code).toBe(EXIT.ok);
    write('clean.csv', 'id\n1\n2\n');
    const clean = await cli(['check', 'clean.csv', '-d', 'privacy']);
    expect(clean.code).toBe(EXIT.ok);
    expect((await cli(['check', 'clean.csv', '-d', 'privacy', '--fail-on', 'review'])).code).toBe(
      clean.out.includes('REVIEW REQUIRED') || clean.out.includes('NOT ASSESSED')
        ? EXIT.findings
        : EXIT.ok,
    );
  });

  it('runs user rules', async () => {
    write(
      'rules.json',
      JSON.stringify({
        id: 'acme.ids.required',
        version: '1.0.0',
        domain: 'acme',
        title: 'Every row has an id',
        severity: 'high',
        status: 'approved',
        check: { type: 'required', params: { dataset: 'clean', field: 'id' } },
      }),
    );
    write('clean.csv', 'id\n1\n\n');
    const run = await cli(['check', 'clean.csv', '--rules', 'rules.json', '-d', 'acme']);
    expect(run.out).toContain('acme.ids.required');
  });

  it('writes reproducible JSON and self-contained HTML', async () => {
    await cli(['check', CUSTOMERS, ORDERS, '-o', 'a.json']);
    await cli(['check', CUSTOMERS, ORDERS, '-o', 'b.json']);
    expect(readFileSync(join(dir, 'a.json'), 'utf8')).toBe(
      readFileSync(join(dir, 'b.json'), 'utf8'),
    );
    expect(readFileSync(join(dir, 'a.json'), 'utf8')).toContain(
      '"generatedAt": "2026-12-28T09:00:00.000Z"',
    );
    const html = await cli(['check', CUSTOMERS, '-o', 'r.html', '--title', 'Customers']);
    expect(html.out).toContain('Report written to');
    expect(html.out).toMatch(/Status: fail \(\d+ failed/);
    const page = readFileSync(join(dir, 'r.html'), 'utf8');
    expect(page).toContain('<title>Customers</title>');
    expect(page).not.toMatch(/<script/i);
    expect(page).not.toContain('4111111111111111');
    expect((await cli(['check', CUSTOMERS, '-o', 'r.txt'])).code).toBe(EXIT.findings);
    expect(readFileSync(join(dir, 'r.txt'), 'utf8')).toContain('WorldCheck report: FAIL');
  });
});

describe('evaluate', () => {
  it('needs a known jurisdiction', async () => {
    expect((await cli(['evaluate', CUSTOMERS])).err).toContain('evaluate needs a jurisdiction');
    const fr = await cli(['evaluate', '-j', 'FR', CUSTOMERS]);
    expect(fr.code).toBe(EXIT.usage);
    expect(fr.err).toContain('Built-in packs cover: BR, DZ, EU, US-CA');
  });

  it('runs only the packs for the jurisdiction, drafts only on request', async () => {
    const skipped = await cli(['evaluate', '-j', 'dz', CUSTOMERS, ORDERS, '--facts', FACTS]);
    expect(skipped.code).toBe(EXIT.ok);
    expect(skipped.out).toContain('Rule packs: dz-18-07@');
    expect(skipped.out).not.toContain('gdpr');
    expect(skipped.err).toContain('8 draft rule(s) were not run. Add --include-draft');
    const eu = await cli([
      'evaluate',
      '-j',
      'EU',
      CUSTOMERS,
      ORDERS,
      '--facts',
      FACTS,
      '--include-draft',
      '-f',
      'json',
    ]);
    const euReport = JSON.parse(eu.out) as { findings: { ruleId: string; outcome: string }[] };
    expect(euReport.findings.every((f) => f.ruleId.startsWith('gdpr.'))).toBe(true);
    expect(eu.err).toContain('draft rules that have not been reviewed');
    const dz = await cli([
      'evaluate',
      '-j',
      'DZ',
      CUSTOMERS,
      ORDERS,
      '--facts',
      FACTS,
      '--include-draft',
      '-f',
      'json',
    ]);
    const dzReport = JSON.parse(dz.out) as { status: string };
    expect(dzReport.status).toBe('review_required');
    expect(
      (
        await cli([
          'evaluate',
          '-j',
          'DZ',
          CUSTOMERS,
          ORDERS,
          '--facts',
          FACTS,
          '--include-draft',
          '--fail-on',
          'review',
        ])
      ).code,
    ).toBe(EXIT.findings);
  });

  it('refuses facts that are not an object', async () => {
    write('facts.json', '[1]');
    expect((await cli(['evaluate', '-j', 'EU', CUSTOMERS, '--facts', 'facts.json'])).err).toContain(
      'must hold a JSON object',
    );
  });

  it('records context from the config', async () => {
    write(
      CONFIG_FILE_NAME,
      JSON.stringify({
        jurisdictions: ['EU'],
        industry: 'retail',
        purpose: 'crm',
        asOf: '2026-06-01',
        facts: { privacy: { lawfulBasis: 'contract' } },
      }),
    );
    const run = await cli(['evaluate', CUSTOMERS, '-f', 'json', '--include-draft']);
    const report = JSON.parse(run.out) as {
      asOf: string;
      context: { industry: string; factsProvided: string[] };
    };
    expect(report.asOf).toBe('2026-06-01');
    expect(report.context.industry).toBe('retail');
    expect(report.context.factsProvided).toEqual(['privacy.lawfulBasis']);
  });
});

describe('report, audit log and verify', () => {
  it('renders saved reports', async () => {
    await cli(['check', CUSTOMERS, '-o', 'r.json']);
    expect((await cli(['report', 'r.json'])).out).toContain('WorldCheck report: FAIL');
    expect((await cli(['report', 'r.json', '-o', 'r.html'])).code).toBe(EXIT.ok);
    expect(readFileSync(join(dir, 'r.html'), 'utf8')).toContain('<!DOCTYPE html>');
    expect((await cli(['report', 'r.json', '-f', 'json'])).out).toContain('"schemaVersion"');
    expect((await cli(['report'])).err).toContain('report takes one file');
    expect((await cli(['report', 'r.json', '-f', 'pdf'])).err).toContain('--format must be one of');
    write('other.json', '{"a": 1}');
    expect((await cli(['report', 'other.json'])).err).toContain('is not a WorldCheck JSON report');
  });

  it('appends chained audit records and verifies reports against them', async () => {
    const first = await cli(['check', CUSTOMERS, '-o', 'one.json', '--audit-log', 'audit.jsonl']);
    expect(first.err).toMatch(/Audit record sha256:[0-9a-f]{64} appended/);
    await cli([
      'evaluate',
      '-j',
      'EU',
      CUSTOMERS,
      '--include-draft',
      '-o',
      'two.json',
      '--audit-log',
      'audit.jsonl',
    ]);
    const lines = readFileSync(join(dir, 'audit.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    const [a, b] = lines.map(
      (l) =>
        JSON.parse(l) as {
          recordHash: string;
          previousRecordHash?: string;
          rulesets: Record<string, { digest?: string }>;
        },
    );
    expect(b?.previousRecordHash).toBe(a?.recordHash);
    expect(b?.rulesets['gdpr']?.digest).toMatch(/^sha256:/);

    const ok = await cli(['verify', 'one.json', '--audit-log', 'audit.jsonl']);
    expect(ok.code).toBe(EXIT.ok);
    expect(ok.out).toContain('the report matches its record');
    expect(ok.out).toContain('does not show that the input data is true');
    expect((await cli(['verify', '--audit-log', 'audit.jsonl'])).out).toContain(
      '2 audit record(s) intact',
    );

    const edited = readFileSync(join(dir, 'one.json'), 'utf8').replace(
      '"status": "fail"',
      '"status": "pass"',
    );
    write('one.json', edited);
    const changed = await cli(['verify', 'one.json', '--audit-log', 'audit.jsonl']);
    expect(changed.code).toBe(EXIT.findings);
    expect(changed.out).toContain('no audit record matches this report');

    write('audit.jsonl', `${lines[1] ?? ''}\n`);
    expect((await cli(['verify', '--audit-log', 'audit.jsonl'])).out).toContain(
      'links to a previous record',
    );
    write('audit.jsonl', 'not json\n');
    expect((await cli(['verify', '--audit-log', 'audit.jsonl'])).err).toContain(
      'line 1 is not valid JSON',
    );
    expect((await cli(['verify', 'one.json'])).err).toContain('verify needs --audit-log');
    expect((await cli(['verify', 'a', 'b', '--audit-log', 'audit.jsonl'])).err).toContain(
      'at most one report',
    );
    expect((await cli(['verify', '--audit-log', 'none.jsonl'])).err).toContain('does not exist');
  });
});

describe('rules', () => {
  it('lists rules by domain or jurisdiction', async () => {
    const all = await cli(['rules']);
    expect(all.out).toContain('quality.');
    expect(all.out).toContain('privacy.payment-cards.unmasked');
    const dz = await cli(['rules', '-j', 'DZ']);
    expect(dz.out).toContain('dz-18-07.prior-formality');
    expect(dz.out).not.toContain('gdpr.');
    expect(dz.out).toContain('quality.');
    write(CONFIG_FILE_NAME, JSON.stringify({ jurisdictions: ['EU'] }));
    const configured = await cli(['rules', '-d', 'integrity']);
    expect(configured.out).toContain('integrity.references.orphans');
    const integrity = await cli(['rules', '-d', 'integrity']);
    expect(integrity.out).toContain('integrity.references.orphans');
    expect(integrity.out).not.toContain('quality.');
  });
});

describe('pack pins', () => {
  it('prints pack digests and refuses packs that differ from their pins', async () => {
    const listed = await cli(['rules', '-j', 'DZ']);
    const line = /^dz-18-07 {2}(\S+) {2}draft {2}(sha256:[0-9a-f]{64})$/m.exec(listed.out);
    expect(line).not.toBeNull();
    const [, version, digest] = line as unknown as [string, string, string];

    write(
      CONFIG_FILE_NAME,
      JSON.stringify({ packPins: { 'dz-18-07': { version, digest }, gdpr: { version: '9.9.9' } } }),
    );
    // The gdpr pin is ignored: a DZ run does not load that pack.
    const ok = await cli(['evaluate', '-j', 'DZ', CUSTOMERS, '--facts', FACTS]);
    expect(ok.code).toBe(EXIT.ok);

    const wrong = `sha256:${'0'.repeat(64)}`;
    write(
      CONFIG_FILE_NAME,
      JSON.stringify({ packPins: { 'dz-18-07': { version: '0.0.1', digest: wrong } } }),
    );
    const refused = await cli(['evaluate', '-j', 'DZ', CUSTOMERS, '--facts', FACTS]);
    expect(refused.code).toBe(EXIT.usage);
    expect(refused.err).toContain('dz-18-07: pinned to version 0.0.1');
    expect(refused.err).toContain(
      `dz-18-07: pinned to digest ${wrong}, but the pack hashes to ${digest}`,
    );
  });

  it('accepts a per-rule time limit from flags or config', async () => {
    expect((await cli(['check', CUSTOMERS, '--timeout', '0'])).code).toBe(EXIT.usage);
    expect((await cli(['check', CUSTOMERS, '--timeout', '600001'])).err).toContain(
      '--timeout must be a whole number of milliseconds from 1 to 600000',
    );
    const ok = await cli(['check', CUSTOMERS, '--timeout', '60000']);
    expect(ok.code).toBe(EXIT.findings);
    expect(parseConfig({ ruleTimeoutMs: 30000 }, dir).ruleTimeoutMs).toBe(30000);
    expect(() => parseConfig({ ruleTimeoutMs: 1.5 }, dir)).toThrow(/"ruleTimeoutMs" must be/);
  });

  it('checks the packPins config shape', () => {
    expect(() =>
      parseConfig(
        { packPins: { a: { digest: 'md5:1' }, b: {}, c: 'x', d: { version: '1.0.0', extra: 1 } } },
        dir,
      ),
    ).toThrow(
      /packPins\.a\.digest" must be sha256[\s\S]*"packPins\.b" must set version[\s\S]*"packPins\.c" must be an object[\s\S]*unknown key "extra" in packPins\.d/,
    );
    expect(() => parseConfig({ packPins: [] }, dir)).toThrow(/"packPins" must be an object/);
  });
});
