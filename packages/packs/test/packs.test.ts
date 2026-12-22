import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION, Engine, type JsonValue } from '@worldcheck/core';
import { registerPrivacy } from '@worldcheck/privacy';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BUILTIN_PACK_FILES,
  BUILTIN_PACK_IDS,
  PackError,
  loadBuiltinPack,
  loadPack,
  loadPackDirectory,
  packDigest,
  registerPack,
  runPackTests,
  satisfiesRange,
  sealPack,
  withPackPins,
  type PackFiles,
  type PackManifest,
} from '../src/node.js';

const clock = (): Date => new Date('2026-12-21T09:00:00Z');
const engine = (): Engine => registerPrivacy(new Engine({ clock }));

/** A deep, writable copy of a built-in pack's files. */
function copyOf(id: string): { manifest: PackManifest; rules: JsonValue[]; tests: JsonValue[] } {
  const files = BUILTIN_PACK_FILES[id] as PackFiles;
  return JSON.parse(
    JSON.stringify({
      manifest: files.manifest,
      rules: files.files['rules.json'],
      tests: files.files['tests.json'],
    }),
  ) as { manifest: PackManifest; rules: JsonValue[]; tests: JsonValue[] };
}

/** Loads edited files, resealing unless `reseal` is false. */
function load(
  edit: (p: { manifest: PackManifest; rules: JsonValue[]; tests: JsonValue[] }) => void,
  reseal = true,
) {
  const p = copyOf('gdpr');
  edit(p);
  const files = { 'rules.json': p.rules, 'tests.json': p.tests };
  if (reseal) p.manifest.integrity = sealPack(p.manifest, files);
  return () => loadPack({ manifest: p.manifest as unknown as JsonValue, files });
}

function problemsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    if (error instanceof PackError) return [...error.problems];
    throw error;
  }
  return [];
}

describe('built-in packs', () => {
  it('ships GDPR, Algeria 18-07 and two skeletons, all draft', () => {
    expect(BUILTIN_PACK_IDS).toEqual(['br-lgpd', 'dz-18-07', 'gdpr', 'us-ca-ccpa']);
    const coverage: Record<string, string> = {};
    for (const id of BUILTIN_PACK_IDS) {
      const pack = loadBuiltinPack(id);
      expect(pack.manifest.status).toBe('draft');
      expect(pack.rules.every((r) => r.status === 'draft')).toBe(true);
      expect(pack.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
      coverage[id] = pack.manifest.coverage;
    }
    expect(coverage).toEqual({
      'br-lgpd': 'skeleton',
      'dz-18-07': 'partial',
      gdpr: 'partial',
      'us-ca-ccpa': 'skeleton',
    });
    expect(loadBuiltinPack('gdpr').rules.length).toBeGreaterThanOrEqual(10);
    expect(loadBuiltinPack('dz-18-07').rules.length).toBeGreaterThanOrEqual(8);
    expect(() => loadBuiltinPack('xx')).toThrow(/No built-in rule pack "xx"/);
  });

  it('every rule traces to a cited source with a link', () => {
    for (const id of BUILTIN_PACK_IDS) {
      const pack = loadBuiltinPack(id);
      const sources = new Map(pack.manifest.sources.map((s) => [s.id, s]));
      for (const rule of pack.rules) {
        expect(rule.references?.length, rule.id).toBeGreaterThan(0);
        for (const ref of rule.references ?? []) {
          const source = sources.get(ref.source);
          expect(source?.url, rule.id).toMatch(/^https:\/\//);
          expect(ref.citation, rule.id).toBeTruthy();
        }
        expect(rule.tags).toContain(`pack:${id}`);
        expect(rule.applicability?.jurisdictions).toEqual(pack.manifest.jurisdictions);
      }
    }
  });

  it.each(BUILTIN_PACK_IDS)('%s passes its own tests', async (id) => {
    const results = await runPackTests(loadBuiltinPack(id), engine);
    expect(results.length).toBeGreaterThan(0);
    expect(results.filter((r) => !r.ok)).toEqual([]);
  });

  it('draft rules are excluded unless asked for', async () => {
    const pack = loadBuiltinPack('gdpr');
    const report = await registerPack(engine(), pack).evaluate(
      {},
      withPackPins({ jurisdictions: ['EU'] }, [pack]),
    );
    const gdpr = report.findings.filter((f) => f.ruleId.startsWith('gdpr.'));
    expect(
      gdpr.every((f) => f.outcome === 'not_assessed' && f.reason?.code === 'excluded_draft'),
    ).toBe(true);
    expect(report.rulesets).toEqual({ gdpr: '0.1.0' });
  });

  it('records pack pins alongside existing ones', () => {
    const pack = loadBuiltinPack('gdpr');
    expect(
      withPackPins({ pins: { engine: '1.0.0', rulesets: { other: '2.0.0' } } }, [pack]).pins,
    ).toEqual({
      engine: '1.0.0',
      rulesets: { other: '2.0.0', gdpr: '0.1.0' },
    });
  });
});

describe('loader', () => {
  it('accepts a resealed copy and computes a stable digest', () => {
    const pack = load(() => undefined)();
    expect(pack.digest).toBe(loadBuiltinPack('gdpr').digest);
    const p = copyOf('gdpr');
    expect(packDigest(p.manifest, p.rules, p.tests)).toBe(pack.digest);
  });

  it('refuses files changed after sealing', () => {
    const problems = problemsOf(
      load((p) => {
        (p.rules[0] as Record<string, JsonValue>)['severity'] = 'low';
      }, false),
    );
    expect(problems).toContain(
      'integrity: rules.json does not match its hash; the file was changed after sealing',
    );
  });

  it('enforces version and digest pins and engine ranges', () => {
    const files = BUILTIN_PACK_FILES['gdpr'] as PackFiles;
    expect(problemsOf(() => loadPack(files, { version: '0.2.0' }))).toEqual([
      'pinned to version 0.2.0, but the pack is 0.1.0',
    ]);
    expect(problemsOf(() => loadPack(files, { digest: 'sha256:00' }))[0]).toMatch(
      /^pinned to digest sha256:00/,
    );
    expect(problemsOf(() => loadPack(files, { engineVersion: '2.0.0' }))).toEqual([
      'requires engine >=1.0.0-rc.1 <2.0.0, but this is 2.0.0',
    ]);
    // The release candidate and the final 1.x releases both satisfy the range.
    for (const engineVersion of ['1.0.0-rc.1', '1.0.0', '1.9.3']) {
      expect(loadPack(files, { engineVersion }).manifest.id).toBe('gdpr');
    }
    expect(problemsOf(() => loadPack(files, { checkTypes: ['fact'] })).length).toBeGreaterThan(0);
    expect(
      loadPack(files, { version: '0.1.0', checkTypes: ['fact', 'personal-data'] }).manifest.id,
    ).toBe('gdpr');
  });

  it('checks the manifest', () => {
    const problems = problemsOf(
      load((p) => {
        const m = p.manifest as unknown as Record<string, unknown>;
        m['specVersion'] = '2.0';
        m['id'] = 'Bad Id';
        m['version'] = 'one';
        m['title'] = '';
        m['status'] = 'final';
        m['coverage'] = 'most';
        m['jurisdictions'] = [];
        m['extra'] = 1;
        m['reviews'] = [{ reviewer: 'x' }];
        m['requires'] = { engine: 5, checkTypes: [1] };
      }, false),
    );
    for (const expected of [
      'manifest: unknown field "extra"',
      'manifest: specVersion must be "1.0"',
      'manifest: id must be lower-case letters, digits and hyphens',
      'manifest: version must be a semantic version',
      'manifest: title is required',
      'manifest: status must be draft, reviewed, approved or deprecated',
      'manifest: coverage must be complete, partial or skeleton',
      'manifest: jurisdictions must be a non-empty list',
      'manifest: reviews[0] needs reviewer, date and status reviewed or approved',
      'manifest: requires.engine must be a version range',
      'manifest: requires.checkTypes must be a list of check types',
    ]) {
      expect(problems).toContain(expected);
    }
    const sources = problemsOf(
      load((p) => {
        (p.manifest as unknown as Record<string, unknown>)['sources'] = [
          { id: 'a', title: 't', citation: 'c', url: 'http://x', consulted: 'yesterday' },
          { id: 'a', title: 't', citation: 'c', url: 'https://x' },
          'nope',
        ];
      }, false),
    );
    expect(sources).toEqual(
      expect.arrayContaining([
        'manifest: sources[0].url must be an https link',
        'manifest: sources[0].consulted must be a date',
        'manifest: duplicate source id "a"',
        'manifest: sources[2] must be an object',
      ]),
    );
    const misc = problemsOf(
      load((p) => {
        const m = p.manifest as unknown as Record<string, unknown>;
        m['sources'] = [];
        m['files'] = {};
        m['integrity'] = [];
        m['requires'] = 'x';
        m['reviews'] = 'x';
      }, false),
    );
    expect(misc).toEqual(
      expect.arrayContaining([
        'manifest: sources must list at least one source',
        'manifest: files.rules and files.tests are required',
        'manifest: integrity must map file names to hashes',
        'manifest: requires must be an object',
        'manifest: reviews must be a list',
      ]),
    );
    expect(problemsOf(() => loadPack({ manifest: '[]', files: {} }))).toEqual([
      'manifest: must be a JSON object',
    ]);
    expect(problemsOf(() => loadPack({ manifest: '{', files: {} }))[0]).toMatch(/^pack\.json: /);
  });

  it('requires matching reviews for reviewed and approved packs', () => {
    const reviewed = problemsOf(load((p) => void (p.manifest.status = 'reviewed')));
    expect(reviewed).toContain(
      'manifest: a reviewed pack needs a review with status reviewed or approved',
    );
    const approved = problemsOf(
      load((p) => {
        p.manifest.status = 'approved';
        p.manifest.reviews = [{ reviewer: 'A. Lawyer', date: '2026-12-01', status: 'reviewed' }];
      }),
    );
    expect(approved).toContain('manifest: an approved pack needs a review with status approved');
    const ok = load((p) => {
      p.manifest.status = 'reviewed';
      p.manifest.reviews = [{ reviewer: 'A. Lawyer', date: '2026-12-01', status: 'reviewed' }];
    })();
    expect(ok.manifest.status).toBe('reviewed');
  });

  it('checks every rule', () => {
    const problems = problemsOf(
      load((p) => {
        const r = (i: number) => p.rules[i] as Record<string, JsonValue>;
        r(0)['id'] = 'other.rule';
        r(1)['references'] = [];
        r(2)['references'] = [{ source: 'unknown', citation: 'Art. 1' }];
        r(3)['references'] = [{ source: 'gdpr' }];
        r(4)['status'] = 'approved';
        r(5)['applicability'] = { jurisdictions: ['DZ'] };
        r(6)['check'] = { type: 'required', field: 'x' };
        r(7)['severity'] = 'huge';
        r(8)['id'] = r(9)['id'] as string;
        p.rules.push({ id: 'gdpr.code', evaluate: 'x' } as never, 'nope' as never);
      }),
    );
    for (const expected of [
      'rules[0] (other.rule): rule id must start with "gdpr."',
      'rules[1] (gdpr.special-category-condition): at least one reference is required',
      'rules[2] (gdpr.storage-limitation): reference source "unknown" is not in the manifest sources',
      'rules[3] (gdpr.records-of-processing): every reference needs a citation',
      'rules[4] (gdpr.categories-recorded): status "approved" is further along than the pack ("draft")',
      'rules[5] (gdpr.dpo-designated): jurisdiction "DZ" is not one of the pack\'s',
      'rules[6] (gdpr.dpia-special-category): check type "required" is not listed in requires.checkTypes',
      'rules[9] (gdpr.security-encryption): duplicate rule id',
      'rules[11] (gdpr.code): pack rules must be declarative (a "check", no code)',
      'rules[12]: must be an object',
    ]) {
      expect(problems).toContain(expected);
    }
    expect(
      problems.some((x) =>
        x.startsWith('rules[7] (gdpr.breach-notification-window): Invalid rule'),
      ),
    ).toBe(true);
    expect(problemsOf(load((p) => void (p.rules = {} as never)))).toContain(
      'rules: must be a list of rules',
    );
  });

  it('checks tests and coverage', () => {
    const problems = problemsOf(
      load((p) => {
        p.tests = [
          { name: 'a', expect: { 'gdpr.lawful-basis': 'maybe', 'gdpr.nope': 'pass' }, extra: 1 },
          { name: 'b', expect: {}, datasets: 'x', context: 5 },
          { expect: {} },
        ] as never;
      }),
    );
    for (const expected of [
      'tests[0]: unknown field "extra"',
      'tests[0]: "maybe" is not an outcome',
      'tests[0]: expects unknown rule "gdpr.nope"',
      'tests[1]: datasets must be a list of { name, records }',
      'tests[1]: context must be an object',
      'tests[2]: needs a name and an expect object',
      'tests: rule "gdpr.storage-limitation" has no test case',
    ]) {
      expect(problems).toContain(expected);
    }
    expect(problemsOf(load((p) => void (p.tests = {} as never)))).toContain(
      'tests: must be a list of test cases',
    );
  });

  it('checks file presence and hash entries', () => {
    const p = copyOf('gdpr');
    p.manifest.integrity = { 'rules.json': 'sha256:x', 'other.json': 'sha256:y' };
    const problems = problemsOf(() =>
      loadPack({ manifest: p.manifest as unknown as JsonValue, files: { 'rules.json': '{' } }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        'file tests.json is missing',
        'integrity: hash for unknown file other.json',
        'rules: must be a list of rules',
      ]),
    );
    expect(problems.some((x) => x.startsWith('rules.json: '))).toBe(true);
    expect(() => sealPack(p.manifest, {})).toThrow(PackError);
    const q = copyOf('gdpr');
    q.manifest.integrity = {};
    expect(
      problemsOf(() =>
        loadPack({
          manifest: q.manifest as unknown as JsonValue,
          files: { 'rules.json': JSON.stringify(q.rules), 'tests.json': JSON.stringify(q.tests) },
        }),
      ),
    ).toEqual(['integrity: no hash for rules.json', 'integrity: no hash for tests.json']);
    expect(new PackError('gdpr', ['x']).message).toBe('Rule pack "gdpr" is invalid:\n- x');
  });

  it('evaluates version ranges', () => {
    expect(satisfiesRange('0.1.0-alpha.1', '>=0.1.0-alpha.0 <1.0.0')).toBe(true);
    expect(satisfiesRange('1.0.0', '>=0.1.0-alpha.0 <1.0.0')).toBe(false);
    expect(satisfiesRange('1.2.3', '=1.2.3')).toBe(true);
    expect(satisfiesRange('1.2.3', '1.2.3')).toBe(true);
    expect(satisfiesRange('1.2.3', '>1.2.3')).toBe(false);
    expect(satisfiesRange('1.2.3', '<=1.2.3')).toBe(true);
    expect(satisfiesRange('1.2.3', '>=x')).toBe(false);
    expect(satisfiesRange(ENGINE_VERSION, '>=0.0.0')).toBe(true);
  });
});

describe('directory loader', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wc-pack-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('loads a pack directory and refuses paths outside it', async () => {
    const p = copyOf('gdpr');
    const packDir = join(dir, 'gdpr');
    mkdirSync(packDir);
    writeFileSync(join(packDir, 'pack.json'), JSON.stringify(p.manifest));
    writeFileSync(
      join(packDir, 'rules.json'),
      JSON.stringify(p.rules, null, 2).replace(/\n/g, '\r\n'),
    );
    writeFileSync(join(packDir, 'tests.json'), JSON.stringify(p.tests));
    const pack = await loadPackDirectory(packDir);
    expect(pack.digest).toBe(loadBuiltinPack('gdpr').digest);

    const evil = join(dir, 'evil');
    mkdirSync(evil);
    writeFileSync(
      join(evil, 'pack.json'),
      JSON.stringify({
        ...p.manifest,
        files: { rules: '../gdpr/rules.json', tests: 'tests.json' },
      }),
    );
    await expect(loadPackDirectory(evil)).rejects.toThrow(/outside the pack directory/);
    await expect(loadPackDirectory(join(dir, 'missing'))).rejects.toThrow();
    mkdirSync(join(dir, 'dirpack'));
    mkdirSync(join(dir, 'dirpack', 'pack.json'));
    await expect(loadPackDirectory(join(dir, 'dirpack'))).rejects.toThrow(/is not a file/);
  });
});
