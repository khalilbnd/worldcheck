# Graph Report - worldcheck  (2026-12-21)

## Corpus Check
- 94 files · ~47,337 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 6, .csv 1)

## Summary
- 797 nodes · 1724 edges · 49 communities (43 shown, 6 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 76 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ec73cefb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- types.ts
- validate.ts
- schemas.test.ts
- core/package.json
- Evaluator behavior
- package.json
- registry.ts
- ci.yml
- compilerOptions
- WorldCheckError
- tasks
- Contributor Covenant Code of Conduct
- phase1-gate.mjs
- config.json
- tsconfig.src.json
- tsconfig.json
- checks.ts
- Security policy
- .prettierrc.json
- .changeset/README.md
- pnpm-workspace.yaml
- core/src/index.ts
- quality/package.json
- .evaluateRule
- engine.ts
- Parser
- alpha-smoke.mjs
- RuleRegistry
- engine.test.ts
- rules.test.ts
- Data quality: input, declarative rules and the quality package
- README.md
- format-report.ts
- gate.test.ts
- EvaluationContext
- adr/README.md
- quality/tsconfig.src.json
- ADR-005: Project name
- quality/tsconfig.json
- WorldCheck
- ADR-002: Hybrid rule format
- ADR-003: Local-first data handling, no telemetry
- ADR-004: Apache License 2.0
- ADR-006: JSON Schema validator without code generation
- registry.test.ts
- 0.1.0-alpha.0
- 0.1.0-alpha.0

## God Nodes (most connected - your core abstractions)
1. `RuleRegistry` - 35 edges
2. `Engine` - 31 edges
3. `WorldCheckError` - 27 edges
4. `qualityRules()` - 25 edges
5. `Parser` - 22 edges
6. `compilerOptions` - 19 edges
7. `JsonValue` - 18 edges
8. `validateRule()` - 17 edges
9. `canonicalJson()` - 15 edges
10. `InputError` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Determinism` --references--> `canonicalJson()`  [INFERRED]
  docs/architecture/evaluator.md → packages/core/src/canonical-json.ts
- `Reading data` --references--> `Dataset`  [INFERRED]
  docs/guide/data-quality.md → packages/core/src/types.ts
- `check()` --indirect_call--> `clock()`  [INFERRED]
  packages/core/test/checks.test.ts → packages/core/test/helpers.ts
- `buildRules()` --calls--> `codeRule()`  [EXTRACTED]
  packages/core/test/determinism.property.test.ts → packages/core/test/helpers.ts
- `run()` --indirect_call--> `clock()`  [INFERRED]
  packages/core/test/determinism.property.test.ts → packages/core/test/helpers.ts

## Import Cycles
- None detected.

## Communities (49 total, 6 thin omitted)

### Community 0 - "types.ts"
Cohesion: 0.10
Nodes (22): DISCLAIMER, REVIEW_REASONS, STATUS_EXPLANATIONS, summarize(), Applicability, ContextSummary, DatasetSource, EngineInfo (+14 more)

### Community 1 - "validate.ts"
Cohesion: 0.14
Nodes (24): ContextValidationError, RuleValidationError, ValidationIssue, compareIdentifiers(), compareSemver(), isSemver(), parse(), ParsedSemver (+16 more)

### Community 2 - "schemas.test.ts"
Cohesion: 0.11
Nodes (11): file, pkg, source, sources, srcDir, ajv, root, validateContextSchema (+3 more)

### Community 3 - "core/package.json"
Cohesion: 0.06
Nodes (42): description, devDependencies, ajv@^8.20.0, fast-check@^5.0.1, ts-json-schema-generator@^3.0.0, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+34 more)

### Community 4 - "Evaluator behavior"
Cohesion: 0.20
Nodes (10): Dependencies, Determinism, Evaluator behavior, Execution controls, Inputs, Order of checks for each rule, Outcomes, Overall status (+2 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (39): noDynamicCode, description, devDependencies, @changesets/cli@^3.2.0, eslint@^10.17.0, @eslint/js@^10.0.1, prettier@^3.10.3, turbo@^2.11.17 (+31 more)

### Community 6 - "registry.ts"
Cohesion: 0.26
Nodes (7): ApplicabilityResult, assessApplicability(), RuleSelector, IsoDate, Rule, RuleId, SemVer

### Community 7 - "ci.yml"
Cohesion: 0.07
Nodes (29): name, runs-on, steps, name, runs-on, steps, strategy, concurrency (+21 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution (+11 more)

### Community 9 - "WorldCheckError"
Cohesion: 0.19
Nodes (9): deepFreeze(), positiveInteger(), sortEvidence(), topologicalOrder(), VersionPinError, WorldCheckError, compareStrings(), sortFindings() (+1 more)

### Community 10 - "tasks"
Cohesion: 0.12
Nodes (15): dependsOn, outputs, $schema, outputs, tasks, build, lint, schemas (+7 more)

### Community 11 - "Contributor Covenant Code of Conduct"
Cohesion: 0.15
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 12 - "phase1-gate.mjs"
Cohesion: 0.29
Nodes (4): context, input, retention, rules

### Community 13 - "config.json"
Cohesion: 0.20
Nodes (9): access, baseBranch, changelog, commit, fixed, ignore, linked, $schema (+1 more)

### Community 14 - "tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 15 - "tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 16 - "checks.ts"
Cohesion: 0.05
Nodes (71): canonicalJson(), serialize(), Bound, CheckDefinition, defineCheck(), enumCheck, expressionCheck, forEachValue() (+63 more)

### Community 17 - "Security policy"
Cohesion: 0.40
Nodes (4): Reporting a vulnerability, Security model (summary), Security policy, Supported versions

### Community 18 - ".prettierrc.json"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

### Community 21 - "core/src/index.ts"
Cohesion: 0.06
Nodes (63): RFC-4180, engine, rules, COUNTRY_CODES, CURRENCY_CODES, BinaryOp, compare(), compileExpression() (+55 more)

### Community 22 - "quality/package.json"
Cohesion: 0.06
Nodes (37): dependencies, @cfworker/json-schema@^4.1.9, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+29 more)

### Community 23 - ".evaluateRule"
Cohesion: 0.09
Nodes (12): copyReferences(), Semaphore, MissingFactError, RuleTimeoutError, clearHostTimeout(), createAbortController(), host, HostAbortController (+4 more)

### Community 24 - "engine.ts"
Cohesion: 0.15
Nodes (18): DEFAULT_MESSAGES, EngineOptions, EvaluateOptions, OUTCOMES, RunSettings, summarizeContext(), FACT_KEY_PATTERN, FORBIDDEN_SEGMENTS (+10 more)

### Community 26 - "alpha-smoke.mjs"
Cohesion: 0.11
Nodes (8): check, outDir, root, SCHEMA_TYPES, app, packs, root, work

### Community 27 - "RuleRegistry"
Cohesion: 0.24
Nodes (13): evaluate(), Engine, RuleRegistry, check(), run(), setup(), engine(), screenSchema() (+5 more)

### Community 28 - "engine.test.ts"
Cohesion: 0.21
Nodes (10): BUILTIN_CHECKS, createEngine(), MAX_RULE_TIMEOUT_MS, customers, orders, sampleReport(), clock(), codeRule() (+2 more)

### Community 29 - "rules.test.ts"
Cohesion: 0.21
Nodes (10): Outcome, buildRules(), outcomes, RuleSpec, specArb, registerQuality(), Case, cases (+2 more)

### Community 30 - "Data quality: input, declarative rules and the quality package"
Cohesion: 0.18
Nodes (11): CSV (streaming), Data quality: input, declarative rules and the quality package, Declarative rules, Expressions, Field paths, JSON, JSON Schema, Reading data (+3 more)

### Community 31 - "README.md"
Cohesion: 0.24
Nodes (4): Example: validate a customer CSV file, @worldcheck/core, License, @worldcheck/quality

### Community 32 - "format-report.ts"
Cohesion: 0.31
Nodes (9): detail(), evidenceLine(), formatReport(), FormatReportOptions, location(), SECTIONS, wrap(), EvaluationReport (+1 more)

### Community 33 - "gate.test.ts"
Cohesion: 0.33
Nodes (7): CodeRule, DeclarativeRule, RuleMetadata, customers, fixedClock(), recordsPresent, retentionDefined

### Community 34 - "EvaluationContext"
Cohesion: 0.39
Nodes (5): isRecord(), normalizeEvidence(), Run, truncate(), EvaluationContext

### Community 35 - "adr/README.md"
Cohesion: 0.29
Nodes (5): ADR-001: Node.js LTS first, with a portable core, Consequences, Context, Decision, Architecture decision records

### Community 36 - "quality/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 37 - "ADR-005: Project name"
Cohesion: 0.33
Nodes (5): ADR-005: Project name, Consequences, Context, Decision, Findings (2026-12-21)

### Community 38 - "quality/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 39 - "WorldCheck"
Cohesion: 0.33
Nodes (6): Development, License, Principles, Quick look, Status, WorldCheck

### Community 40 - "ADR-002: Hybrid rule format"
Cohesion: 0.40
Nodes (4): ADR-002: Hybrid rule format, Consequences, Context, Decision

### Community 41 - "ADR-003: Local-first data handling, no telemetry"
Cohesion: 0.40
Nodes (4): ADR-003: Local-first data handling, no telemetry, Consequences, Context, Decision

### Community 42 - "ADR-004: Apache License 2.0"
Cohesion: 0.40
Nodes (4): ADR-004: Apache License 2.0, Consequences, Context, Decision

### Community 43 - "ADR-006: JSON Schema validator without code generation"
Cohesion: 0.40
Nodes (4): ADR-006: JSON Schema validator without code generation, Consequences, Context, Decision

### Community 45 - "0.1.0-alpha.0"
Cohesion: 0.40
Nodes (4): 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/quality

### Community 46 - "0.1.0-alpha.0"
Cohesion: 0.50
Nodes (3): 0.1.0-alpha.0, Minor Changes, @worldcheck/core

## Knowledge Gaps
- **5 isolated node(s):** `RFC-4180`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 312 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Dataset` connect `checks.ts` to `types.ts`, `gate.test.ts`, `EvaluationContext`, `WorldCheckError`, `core/src/index.ts`, `engine.ts`, `engine.test.ts`, `rules.test.ts`, `Data quality: input, declarative rules and the quality package`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `qualityRules()` (e.g. with `.fail()` and `.pass()`) actually correct?**
  _`qualityRules()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-4180`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10144927536231885 - nodes in this community are weakly interconnected._
- **Why does `@cfworker/json-schema` connect `quality/package.json` to `checks.ts`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `validate.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14408602150537633 - nodes in this community are weakly interconnected._
- **Why does `canonicalJson()` connect `checks.ts` to `gate.test.ts`, `Evaluator behavior`, `phase1-gate.mjs`, `core/src/index.ts`, `engine.ts`, `RuleRegistry`, `rules.test.ts`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._