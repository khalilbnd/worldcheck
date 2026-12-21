# Graph Report - worldcheck  (2026-12-21)

## Corpus Check
- 55 files · ~21,729 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 6)

## Summary
- 476 nodes · 866 edges · 21 communities (18 shown, 3 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 27 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- engine.ts
- index.ts
- schemas.test.ts
- core/package.json
- Evaluator behavior
- package.json
- RuleRegistry
- ci.yml
- compilerOptions
- WorldCheckError
- tasks
- Contributor Covenant Code of Conduct
- phase1-gate.mjs
- config.json
- tsconfig.src.json
- tsconfig.json
- RuleExecutionContext
- Security policy
- .prettierrc.json
- .changeset/README.md
- pnpm-workspace.yaml

## God Nodes (most connected - your core abstractions)
1. `RuleRegistry` - 27 edges
2. `Engine` - 20 edges
3. `compilerOptions` - 19 edges
4. `WorldCheckError` - 18 edges
5. `validateRule()` - 17 edges
6. `Rule` - 14 edges
7. `validateContext()` - 14 edges
8. `scripts` - 12 edges
9. `vitest` - 11 edges
10. `Evaluator behavior` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Determinism` --references--> `clock()`  [INFERRED]
  docs/architecture/evaluator.md → packages/core/test/helpers.ts
- `Decision` --references--> `check()`  [INFERRED]
  docs/adr/002-rule-format.md → packages/core/scripts/phase1-gate.mjs
- `Determinism` --references--> `canonicalJson()`  [INFERRED]
  docs/architecture/evaluator.md → packages/core/src/canonical-json.ts
- `topologicalOrder()` --indirect_call--> `compareStrings()`  [INFERRED]
  packages/core/src/engine.ts → packages/core/src/report.ts
- `run()` --calls--> `canonicalJson()`  [EXTRACTED]
  packages/core/test/determinism.property.test.ts → packages/core/src/canonical-json.ts

## Import Cycles
- None detected.

## Communities (21 total, 3 thin omitted)

### Community 0 - "engine.ts"
Cohesion: 0.05
Nodes (53): copyReferences(), deepFreeze(), DEFAULT_MESSAGES, EngineOptions, EvaluateOptions, isRecord(), normalizeEvidence(), OUTCOMES (+45 more)

### Community 1 - "index.ts"
Cohesion: 0.10
Nodes (38): Determinism, canonicalJson(), serialize(), FACT_KEY_PATTERN, FORBIDDEN_SEGMENTS, isPlainObject(), listFactKeys(), lookupFact() (+30 more)

### Community 2 - "schemas.test.ts"
Cohesion: 0.06
Nodes (28): check, outDir, root, SCHEMA_TYPES, file, pkg, source, RuleValidationError (+20 more)

### Community 3 - "core/package.json"
Cohesion: 0.05
Nodes (41): description, devDependencies, ajv@^8.20.0, fast-check@^5.0.1, ts-json-schema-generator@^3.0.0, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+33 more)

### Community 4 - "Evaluator behavior"
Cohesion: 0.05
Nodes (34): ADR-001: Node.js LTS first, with a portable core, Consequences, Context, Decision, ADR-003: Local-first data handling, no telemetry, Consequences, Context, Decision (+26 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (38): noDynamicCode, description, devDependencies, @changesets/cli@^3.2.0, eslint@^10.17.0, @eslint/js@^10.0.1, prettier@^3.10.3, turbo@^2.11.17 (+30 more)

### Community 6 - "RuleRegistry"
Cohesion: 0.12
Nodes (20): evaluate(), createEngine(), Engine, VersionPinError, ApplicabilityResult, assessApplicability(), RuleRegistry, RuleSelector (+12 more)

### Community 7 - "ci.yml"
Cohesion: 0.07
Nodes (29): name, runs-on, steps, name, runs-on, steps, strategy, concurrency (+21 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution (+11 more)

### Community 9 - "WorldCheckError"
Cohesion: 0.16
Nodes (9): positiveInteger(), topologicalOrder(), ContextValidationError, DependencyCycleError, DuplicateRuleError, MissingFactError, RuleTimeoutError, ValidationIssue (+1 more)

### Community 10 - "tasks"
Cohesion: 0.12
Nodes (15): dependsOn, outputs, $schema, outputs, tasks, build, lint, schemas (+7 more)

### Community 11 - "Contributor Covenant Code of Conduct"
Cohesion: 0.15
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 12 - "phase1-gate.mjs"
Cohesion: 0.17
Nodes (9): ADR-002: Hybrid rule format, Consequences, Context, Decision, check(), context, input, retention (+1 more)

### Community 13 - "config.json"
Cohesion: 0.20
Nodes (9): access, baseBranch, changelog, commit, fixed, ignore, linked, $schema (+1 more)

### Community 14 - "tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 15 - "tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 17 - "Security policy"
Cohesion: 0.40
Nodes (4): Reporting a vulnerability, Security model (summary), Security policy, Supported versions

### Community 18 - ".prettierrc.json"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

## Knowledge Gaps
- **2 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 219 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Evaluator behavior` connect `Evaluator behavior` to `index.ts`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `engine.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054773082942097026 - nodes in this community are weakly interconnected._
- **Why does `Determinism` connect `index.ts` to `Evaluator behavior`, `RuleRegistry`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09528214616096208 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `schemas.test.ts` to `index.ts`, `core/package.json`, `RuleRegistry`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Should `schemas.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06448202959830866 - nodes in this community are weakly interconnected._