/** Registering packs with an engine, and running their tests. */
import type { Dataset, Engine, EvaluationContext, Outcome } from '@worldcheck/core';
import type { LoadedPack } from './spec.js';

/** Registers a pack's rules. Returns the engine for chaining. */
export function registerPack(engine: Engine, pack: LoadedPack): Engine {
  engine.registry.registerAll(pack.rules);
  return engine;
}

/**
 * Adds the packs' versions to the context's `pins.rulesets`, so the report
 * records which pack versions produced it.
 */
export function withPackPins(
  context: EvaluationContext,
  packs: readonly LoadedPack[],
): EvaluationContext {
  const rulesets = { ...(context.pins?.rulesets ?? {}) };
  for (const p of packs) rulesets[p.manifest.id] = p.manifest.version;
  return { ...context, pins: { ...context.pins, rulesets } };
}

export interface PackTestResult {
  test: string;
  ruleId: string;
  expected: Outcome;
  actual: Outcome | undefined;
  ok: boolean;
}

/**
 * Runs a pack's test cases. `createEngine` must return a fresh engine with
 * the check types the pack needs (for example with `registerPrivacy`).
 * Draft rules are included, since tests exist to review them.
 */
export async function runPackTests(
  pack: LoadedPack,
  createEngine: () => Engine,
): Promise<PackTestResult[]> {
  const results: PackTestResult[] = [];
  for (const test of pack.tests) {
    const engine = registerPack(createEngine(), pack);
    const datasets: Dataset[] = (test.datasets ?? []).map((d) => ({
      name: d.name,
      records: d.records,
    }));
    const context: EvaluationContext = {
      ...test.context,
      jurisdictions: test.context?.jurisdictions ?? pack.manifest.jurisdictions,
    };
    const report = await engine.evaluate({ datasets }, context, {
      ruleIds: Object.keys(test.expect),
      includeDraft: true,
      includeDeprecated: true,
    });
    for (const [ruleId, expected] of Object.entries(test.expect)) {
      const actual = report.findings.find((f) => f.ruleId === ruleId)?.outcome;
      results.push({ test: test.name, ruleId, expected, actual, ok: actual === expected });
    }
  }
  return results;
}
