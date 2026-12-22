import { describe, expect, it, vi } from 'vitest';
import {
  ContextValidationError,
  Engine,
  MAX_RULE_TIMEOUT_MS,
  RuleRegistry,
  VersionPinError,
  WorldCheckError,
  createEngine,
  type Finding,
  type Rule,
} from '../src/index.js';
import { ENGINE_VERSION } from '../src/version.js';
import { clock, codeRule, declarativeRule, delay } from './helpers.js';

function setup(rules: Rule[], options: ConstructorParameters<typeof Engine>[0] = {}): Engine {
  const registry = new RuleRegistry();
  registry.registerAll(rules);
  return new Engine({ registry, clock, ...options });
}

function byId(findings: Finding[], id: string): Finding {
  const f = findings.find((x) => x.ruleId === id);
  if (f === undefined) throw new Error(`no finding for ${id}`);
  return f;
}

describe('Engine: outcomes', () => {
  it('records all five outcomes and summarizes them', async () => {
    const engine = setup([
      codeRule('r.pass'),
      codeRule('r.fail', { outcome: 'fail' }, { severity: 'critical' }),
      codeRule('r.unknown', { outcome: 'unknown', missingFacts: ['b', 'a', 'a'] }),
      codeRule('r.na', { outcome: 'not_applicable', message: 'n/a' }),
      codeRule('r.na2', { outcome: 'not_assessed' }),
    ]);
    const report = await engine.evaluate();
    expect(report.summary.outcomes).toEqual({
      pass: 1,
      fail: 1,
      unknown: 1,
      not_assessed: 1,
      not_applicable: 1,
    });
    expect(report.summary.failuresBySeverity.critical).toBe(1);
    expect(report.status).toBe('fail');
    expect(byId(report.findings, 'r.unknown').missingFacts).toEqual(['a', 'b']);
    expect(byId(report.findings, 'r.na').message).toBe('n/a');
    expect(byId(report.findings, 'r.pass').message).toBe('Check passed.');
  });

  it('gives not_assessed status when nothing ran', async () => {
    const report = await setup([]).evaluate();
    expect(report.status).toBe('not_assessed');
    expect(report.findings).toEqual([]);
  });

  it('never reports a pass when required facts are missing', async () => {
    const evaluate = vi.fn(() => ({ outcome: 'pass' as const }));
    const engine = setup([
      codeRule('r', evaluate, { requires: { facts: ['org.dpo', 'org.name'] } }),
    ]);
    const report = await engine.evaluate({}, { facts: { org: { name: 'Acme', dpo: null } } });
    expect(report.findings[0]).toMatchObject({ outcome: 'unknown', missingFacts: ['org.dpo'] });
    expect(evaluate).not.toHaveBeenCalled();
    expect(report.status).toBe('review_required');
  });

  it('turns requireFact on a missing fact into unknown', async () => {
    const engine = setup([
      codeRule('s', undefined, {
        evaluate: (ctx) => {
          ctx.requireFact('org.lawfulBasis');
          return { outcome: 'pass' };
        },
      }),
    ]);
    const report = await engine.evaluate();
    expect(byId(report.findings, 's')).toMatchObject({
      outcome: 'unknown',
      reason: { code: 'missing_context' },
      missingFacts: ['org.lawfulBasis'],
    });
  });

  it('exposes facts, datasets and asOf to rules', async () => {
    let seen: unknown[] = [];
    const engine = setup([
      codeRule('r', undefined, {
        evaluate: (ctx) => {
          seen = [
            ctx.fact('a.b'),
            ctx.fact('a.missing'),
            ctx.requireFact('a.b'),
            ctx.dataset('d')?.records.length,
            ctx.dataset('nope'),
            ctx.datasets.length,
            ctx.asOf,
            ctx.rule.id,
            ctx.signal.aborted,
          ];
          return { outcome: 'pass' };
        },
      }),
    ]);
    await engine.evaluate(
      { datasets: [{ name: 'd', records: [{ x: 1 }] }] },
      { facts: { a: { b: 2 } } },
    );
    expect(seen).toEqual([2, undefined, 2, 1, undefined, 1, '2026-12-21', 'r', false]);
  });

  it('gives rules a frozen context they cannot change', async () => {
    const engine = setup([
      codeRule('mutator', undefined, {
        evaluate: (ctx) => {
          (ctx.context.facts as Record<string, unknown>)['x'] = 1;
          return { outcome: 'pass' };
        },
      }),
    ]);
    const finding = (await engine.evaluate({}, { facts: { a: 1 } })).findings[0];
    expect(finding?.reason?.code).toBe('rule_error');
  });

  it('records context keys but never fact values', async () => {
    const report = await setup([codeRule('r')]).evaluate(
      {},
      {
        jurisdictions: ['EU'],
        industry: 'retail',
        purpose: 'marketing',
        facts: { secret: 'value-xyz' },
      },
    );
    expect(report.context).toEqual({
      jurisdictions: ['EU'],
      industry: 'retail',
      purpose: 'marketing',
      factsProvided: ['secret'],
    });
    expect(JSON.stringify(report)).not.toContain('value-xyz');
  });

  it('copies rule references and remediation into findings', async () => {
    const engine = setup([
      codeRule('r', undefined, {
        remediation: 'Fix it.',
        references: [
          {
            source: 'GDPR',
            citation: 'Art. 30',
            title: 'Records',
            url: 'https://eur-lex.europa.eu/',
          },
          { source: 'Policy' },
        ],
      }),
    ]);
    const finding = (await engine.evaluate()).findings[0];
    expect(finding?.references).toEqual([
      { source: 'GDPR', citation: 'Art. 30', title: 'Records', url: 'https://eur-lex.europa.eu/' },
      { source: 'Policy' },
    ]);
    expect(finding?.remediation).toBe('Fix it.');
  });
});

describe('Engine: lifecycle and applicability', () => {
  const rules = (): Rule[] => [
    codeRule('draft', undefined, { status: 'draft' }),
    codeRule('old', undefined, { status: 'deprecated', replacedBy: ['new'] }),
    codeRule('old2', undefined, { status: 'deprecated' }),
    codeRule('eu', undefined, { applicability: { jurisdictions: ['EU'] } }),
    codeRule('health', undefined, { applicability: { industries: ['health'] } }),
    codeRule('future', undefined, { effectiveFrom: '2030-01-01' }),
    codeRule('past', undefined, { effectiveUntil: '2020-01-01' }),
  ];

  it('excludes drafts and deprecated rules by default without requiring review', async () => {
    const report = await setup(rules()).evaluate({}, { jurisdictions: ['DZ'], industry: 'retail' });
    expect(byId(report.findings, 'draft').reason?.code).toBe('excluded_draft');
    expect(byId(report.findings, 'old').reason).toEqual({
      code: 'excluded_deprecated',
      detail: 'Deprecated rule excluded. Replaced by new.',
    });
    expect(byId(report.findings, 'old2').reason?.code).toBe('excluded_deprecated');
    expect(byId(report.findings, 'eu')).toMatchObject({
      outcome: 'not_applicable',
      reason: { code: 'out_of_scope' },
    });
    expect(byId(report.findings, 'health').outcome).toBe('not_applicable');
    expect(byId(report.findings, 'future').reason?.code).toBe('not_yet_effective');
    expect(byId(report.findings, 'past').reason?.code).toBe('no_longer_effective');
    expect(report.status).toBe('not_assessed');
  });

  it('runs drafts and deprecated rules when opted in', async () => {
    const report = await setup(rules()).evaluate(
      {},
      { jurisdictions: ['EU'], industry: 'health', asOf: '2031-06-01' },
      { includeDraft: true, includeDeprecated: true },
    );
    for (const id of ['draft', 'old', 'eu', 'health', 'future']) {
      expect(byId(report.findings, id).outcome).toBe('pass');
    }
    expect(report.asOf).toBe('2031-06-01');
  });

  it('returns unknown when applicability needs context that is missing', async () => {
    const report = await setup(rules()).evaluate();
    expect(byId(report.findings, 'eu')).toMatchObject({
      outcome: 'unknown',
      missingFacts: ['jurisdictions'],
    });
    expect(report.status).toBe('review_required');
  });

  it('filters by domain, rule id and tag', async () => {
    const engine = setup([
      codeRule('a', undefined, { domain: 'quality', tags: ['x'] }),
      codeRule('b', undefined, { domain: 'privacy', tags: ['y'] }),
      codeRule('c', undefined, { domain: 'privacy' }),
    ]);
    const ids = async (o: Parameters<Engine['evaluate']>[2]): Promise<string[]> =>
      (await engine.evaluate({}, {}, o)).findings.map((f) => f.ruleId);
    expect(await ids({ domains: ['privacy'] })).toEqual(['b', 'c']);
    expect(await ids({ ruleIds: ['a', 'c'] })).toEqual(['c', 'a']);
    expect(await ids({ tags: ['x'] })).toEqual(['a']);
  });
});

describe('Engine: dependencies', () => {
  it('runs prerequisites first and exposes their outcome', async () => {
    const order: string[] = [];
    let seen: unknown;
    const engine = setup([
      codeRule(
        'b',
        () => {
          order.push('b');
          return { outcome: 'pass' };
        },
        { dependsOn: ['a'] },
      ),
      codeRule('a', async () => {
        await delay(10);
        order.push('a');
        return { outcome: 'pass' };
      }),
      codeRule('c', undefined, {
        dependsOn: ['b'],
        evaluate: (ctx) => {
          seen = [ctx.dependency('b'), ctx.dependency('a')];
          return { outcome: 'pass' };
        },
      }),
    ]);
    const report = await engine.evaluate();
    expect(order).toEqual(['a', 'b']);
    expect(seen).toEqual(['pass', undefined]);
    expect(report.status).toBe('pass');
  });

  it('pulls in prerequisites that the selector left out', async () => {
    const engine = setup([
      codeRule('a', undefined, { domain: 'privacy' }),
      codeRule('b', undefined, { dependsOn: ['a'] }),
    ]);
    const report = await engine.evaluate({}, {}, { domains: ['quality'] });
    expect(report.findings.map((f) => f.ruleId)).toEqual(['a', 'b']);
  });

  it('classifies unmet prerequisites', async () => {
    const engine = setup([
      codeRule('fails', { outcome: 'fail' }),
      codeRule('na', { outcome: 'not_applicable' }),
      codeRule('draft', undefined, { status: 'draft' }),
      codeRule('d1', undefined, { dependsOn: ['fails'] }),
      codeRule('d2', undefined, { dependsOn: ['na'] }),
      codeRule('d3', undefined, { dependsOn: ['draft'] }),
      codeRule('d4', undefined, { dependsOn: ['d3'] }),
      codeRule('d5', undefined, { dependsOn: ['ghost'] }),
    ]);
    const { findings } = await engine.evaluate();
    expect(byId(findings, 'd1').reason?.code).toBe('dependency_not_passed');
    expect(byId(findings, 'd1').reason?.detail).toContain('fails (fail)');
    expect(byId(findings, 'd2')).toMatchObject({
      outcome: 'not_applicable',
      reason: { code: 'dependency_not_applicable' },
    });
    expect(byId(findings, 'd3').reason?.code).toBe('dependency_excluded');
    expect(byId(findings, 'd4').reason?.code).toBe('dependency_excluded');
    expect(byId(findings, 'd5').reason?.code).toBe('dependency_missing');
  });
});

describe('Engine: isolation, timeouts and concurrency', () => {
  it('isolates a throwing rule and hides its message by default', async () => {
    const engine = setup([
      codeRule('boom', () => {
        throw new TypeError('bad value jane@example.com');
      }),
      codeRule('fine'),
    ]);
    const report = await engine.evaluate();
    const boom = byId(report.findings, 'boom');
    expect(boom).toMatchObject({ outcome: 'not_assessed', reason: { code: 'rule_error' } });
    expect(JSON.stringify(report)).not.toContain('jane@example.com');
    expect(boom.message).toContain('TypeError');
    expect(byId(report.findings, 'fine').outcome).toBe('pass');
    expect(report.status).toBe('review_required');
  });

  it('shows error messages when asked', async () => {
    const engine = setup(
      [
        codeRule('boom', () => Promise.reject(new Error('detail here'))),
        codeRule('weird', () => {
          throw 'a string';
        }),
      ],
      { exposeErrorMessages: true },
    );
    const { findings } = await engine.evaluate();
    expect(byId(findings, 'boom').message).toBe('Rule threw Error: detail here');
    expect(byId(findings, 'weird').message).toContain('Non-error value');
  });

  it('times out a rule, aborts its signal and keeps going', async () => {
    let aborted = false;
    const engine = setup([
      codeRule('slow', undefined, {
        timeoutMs: 20,
        evaluate: (ctx) =>
          new Promise(() => {
            ctx.signal.addEventListener(
              'abort',
              () => {
                aborted = true;
              },
              { once: true },
            );
          }),
      }),
      codeRule('late-reject', () => delay(30).then(() => Promise.reject(new Error('late'))), {
        timeoutMs: 10,
      }),
      codeRule('fast'),
    ]);
    const report = await engine.evaluate();
    await delay(40);
    expect(byId(report.findings, 'slow')).toMatchObject({
      outcome: 'not_assessed',
      reason: { code: 'timeout' },
    });
    expect(byId(report.findings, 'late-reject').reason?.code).toBe('timeout');
    expect(aborted).toBe(true);
    expect(byId(report.findings, 'fast').outcome).toBe('pass');
  });

  it('times out synchronous rules that check the time', async () => {
    const spin = (ms: number) => {
      const end = performance.now() + ms;
      while (performance.now() < end) {
        /* busy */
      }
    };
    const engine = setup([
      codeRule('stuck', undefined, {
        timeoutMs: 5,
        evaluate: (ctx) => {
          for (;;) ctx.checkTime();
        },
      }),
      // Three synchronous rules start together and run one after another;
      // each is charged only its own 30 ms, so none reaches 50 ms.
      ...['a', 'b', 'c'].map((id) =>
        codeRule(id, undefined, {
          timeoutMs: 50,
          evaluate: (ctx) => {
            spin(30);
            ctx.checkTime();
            return { outcome: 'pass' as const };
          },
        }),
      ),
    ]);
    const report = await engine.evaluate();
    expect(byId(report.findings, 'stuck')).toMatchObject({
      outcome: 'not_assessed',
      reason: { code: 'timeout' },
      message: 'Rule exceeded its time limit of 5 ms',
    });
    for (const id of ['a', 'b', 'c']) expect(byId(report.findings, id).outcome).toBe('pass');
  });

  it('enforces time limits inside built-in checks on large data', async () => {
    // Enough records to cross the periodic time check (every 4,096) many times.
    const records = Array.from({ length: 50_000 }, (_, i) => ({
      id: i,
      email: `u${i}@example.com`,
    }));
    const engine = setup([
      declarativeRule(
        'emails',
        { type: 'format', dataset: 'users', field: 'email', format: 'email' },
        { timeoutMs: 1 },
      ),
    ]);
    const report = await engine.evaluate({ datasets: [{ name: 'users', records }] });
    expect(byId(report.findings, 'emails').reason?.code).toBe('timeout');
  }, 30_000);

  it('uses the engine default timeout', async () => {
    const engine = setup(
      [codeRule('slow', () => delay(50).then(() => ({ outcome: 'pass' as const })))],
      { defaultTimeoutMs: 10 },
    );
    expect((await engine.evaluate()).findings[0]?.reason?.code).toBe('timeout');
  });

  it('runs independent rules concurrently, within the limit', async () => {
    let running = 0;
    let peak = 0;
    const work = async (): Promise<{ outcome: 'pass' }> => {
      running++;
      peak = Math.max(peak, running);
      await delay(15);
      running--;
      return { outcome: 'pass' };
    };
    const rules = Array.from({ length: 10 }, (_, i) => codeRule(`r${i}`, work));
    await setup(rules, { concurrency: 3 }).evaluate();
    expect(peak).toBe(3);
    peak = 0;
    await setup(rules, { concurrency: 1 }).evaluate();
    expect(peak).toBe(1);
  });

  it('rejects invalid results', async () => {
    const engine = setup([
      codeRule('a', () => null as never),
      codeRule('b', () => ({ outcome: 'passed' }) as never),
      codeRule('c', () => ({ outcome: 'pass', message: 3 }) as never),
      codeRule('d', () => ({ outcome: 'unknown', missingFacts: [1] }) as never),
      codeRule('e', () => ({ outcome: 'pass', evidence: 'x' }) as never),
      codeRule('f', () => ({ outcome: 'pass', evidence: [{ record: -1 }] }) as never),
      codeRule('g', () => ({ outcome: 'pass', evidence: [{ maskedValue: 5 }] }) as never),
      codeRule('h', () => ({ outcome: 'pass', evidence: [{ dataset: 5 }] }) as never),
      codeRule('i', () => ({ outcome: 'pass', evidence: [{ path: 5 }] }) as never),
      codeRule('j', () => ({ outcome: 'pass', evidence: [{ note: 5 }] }) as never),
      codeRule('k', () => ({ outcome: 'pass', evidence: [7] }) as never),
    ]);
    const { findings } = await engine.evaluate();
    expect(findings).toHaveLength(11);
    for (const f of findings) {
      expect([f.ruleId, f.outcome, f.reason?.code]).toEqual([
        f.ruleId,
        'not_assessed',
        'invalid_result',
      ]);
    }
  });
});

describe('Engine: evidence', () => {
  it('sorts, numbers, cleans and limits evidence', async () => {
    const engine = setup(
      [
        codeRule('r', () => ({
          outcome: 'fail',
          message: 'm'.repeat(3000),
          evidence: [
            {
              dataset: 'd',
              record: 2,
              path: 'email',
              maskedValue: 'j***@e***.com',
              raw: 'leak',
            } as never,
            { dataset: 'd', record: 1, path: 'email', note: 'n', maskedValue: 'x'.repeat(400) },
            { dataset: 'd', record: 1, path: 'name' },
            { dataset: 'a' },
          ],
        })),
      ],
      { maxEvidencePerFinding: 3 },
    );
    const finding = (await engine.evaluate()).findings[0] as Finding;
    expect(finding.evidence.map((e) => [e.id, e.dataset, e.record, e.path])).toEqual([
      ['r#1', 'a', undefined, undefined],
      ['r#2', 'd', 1, 'email'],
      ['r#3', 'd', 1, 'name'],
    ]);
    expect(finding.evidenceOmitted).toBe(1);
    expect(finding.evidence[1]?.maskedValue).toHaveLength(256);
    expect(finding.message).toHaveLength(2000);
    expect(JSON.stringify(finding)).not.toContain('leak');
  });
});

describe('Engine: declarative checks', () => {
  it('dispatches to registered check handlers', async () => {
    const engine = setup([
      declarativeRule('d.ok', { type: 'always', outcome: 'fail' }),
      declarativeRule('d.missing', { type: 'unknown-type' }),
    ]);
    engine.registerCheckType('always', (check) => ({ outcome: check['outcome'] as 'fail' }));
    expect(engine.checkTypes()).toContain('always');
    const { findings } = await engine.evaluate();
    expect(byId(findings, 'd.ok').outcome).toBe('fail');
    expect(byId(findings, 'd.missing').reason?.code).toBe('unsupported_check');
  });

  it('validates check types and handlers', () => {
    const engine = createEngine({ checkHandlers: { ok: () => ({ outcome: 'pass' }) } });
    expect(() => engine.registerCheckType('Bad Type', () => ({ outcome: 'pass' }))).toThrow(
      WorldCheckError,
    );
    expect(() => engine.registerCheckType('x', 'nope' as never)).toThrow(/must be a function/);
    expect(() => engine.registerCheckType('ok', () => ({ outcome: 'pass' }))).toThrow(/already/);
  });
});

describe('Engine: inputs, options and pins', () => {
  it('validates options', () => {
    expect(() => new Engine({ concurrency: 0 })).toThrow(/positive integer/);
    expect(() => new Engine({ defaultTimeoutMs: 1.5 })).toThrow(/positive integer/);
    expect(() => new Engine({ defaultTimeoutMs: MAX_RULE_TIMEOUT_MS + 1 })).toThrow(/at most/);
  });

  it('rejects malformed input and context', async () => {
    const engine = setup([]);
    await expect(engine.evaluate(null as never)).rejects.toThrow(/Input must be an object/);
    await expect(engine.evaluate({ datasets: 'x' as never })).rejects.toThrow(/array/);
    await expect(engine.evaluate({ datasets: [{ name: 1 } as never] })).rejects.toThrow(/name/);
    await expect(
      engine.evaluate({
        datasets: [
          { name: 'a', records: [] },
          { name: 'a', records: [] },
        ],
      }),
    ).rejects.toThrow(/Duplicate/);
    await expect(engine.evaluate({}, { jurisdictions: 'EU' } as never)).rejects.toThrow(
      ContextValidationError,
    );
  });

  it('rejects an invalid clock', async () => {
    const engine = new Engine({ clock: () => new Date('nope') });
    await expect(engine.evaluate()).rejects.toThrow(/clock/);
  });

  it('enforces engine and rule pins and records ruleset pins', async () => {
    const registry = new RuleRegistry();
    registry.register(codeRule('r', { outcome: 'fail' }, { version: '1.0.0' }));
    registry.register(codeRule('r', { outcome: 'pass' }, { version: '1.1.0' }));
    registry.register(codeRule('s', undefined, { dependsOn: ['r'] }));
    const engine = new Engine({ registry, clock });
    expect((await engine.evaluate()).findings.map((f) => f.ruleVersion)).toEqual([
      '1.1.0',
      '1.0.0',
    ]);
    const pinned = await engine.evaluate(
      {},
      {
        pins: {
          engine: ENGINE_VERSION,
          rules: { r: '1.0.0' },
          rulesets: { z: '2.0.0', a: '1.0.0' },
        },
      },
    );
    expect(pinned.findings[0]).toMatchObject({ ruleVersion: '1.0.0', outcome: 'fail' });
    expect(Object.keys(pinned.rulesets)).toEqual(['a', 'z']);
    const viaDep = await engine.evaluate(
      {},
      { pins: { rules: { r: '1.0.0' } } },
      { ruleIds: ['s'] },
    );
    expect(viaDep.findings.map((f) => [f.ruleId, f.ruleVersion])).toEqual([
      ['r', '1.0.0'],
      ['s', '1.0.0'],
    ]);
    await expect(engine.evaluate({}, { pins: { engine: '99.0.0' } })).rejects.toThrow(
      VersionPinError,
    );
    await expect(engine.evaluate({}, { pins: { rules: { r: '3.0.0' } } })).rejects.toThrow(
      VersionPinError,
    );
  });

  it('uses the real clock by default', async () => {
    const report = await new Engine().evaluate();
    expect(Date.parse(report.generatedAt)).not.toBeNaN();
  });
});
