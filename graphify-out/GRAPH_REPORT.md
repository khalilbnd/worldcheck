# Graph Report - worldcheck  (2026-12-21)

## Corpus Check
- 210 files · ~98,311 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 6, .csv 3)

## Summary
- 1657 nodes · 3495 edges · 111 communities (96 shown, 15 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 132 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fe3c9842`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- types.ts
- validate.ts
- ref_node_fs
- core/package.json
- canonicalJson
- scripts
- registry.ts
- ci.yml
- compilerOptions
- WorldCheckError
- tasks
- Contributor Covenant Code of Conduct
- Engine
- config.json
- tsconfig.src.json
- tsconfig.json
- checks.ts
- Security policy
- .prettierrc.json
- .changeset/README.md
- pnpm-workspace.yaml
- phase3-gate.mjs
- quality/package.json
- .evaluateRule
- config.ts
- expression.ts
- generate-schemas.mjs
- ref_vitest
- engine.test.ts
- packs/src/index.ts
- Data quality: input, declarative rules and the quality package
- README.md
- format-report.ts
- gate.test.ts
- detect.ts
- adr/README.md
- quality/tsconfig.src.json
- packs/package.json
- quality/tsconfig.json
- Get started
- cli/package.json
- integrity/package.json
- privacy/package.json
- report/package.json
- registry.ts
- 0.1.0-alpha.0
- @worldcheck/core
- cli.ts
- integrity/src/rules.ts
- phase4-gate.mjs
- quality/src/rules.ts
- audit.ts
- JsonValue
- core/src/index.ts
- examples.md
- cli/src/index.ts
- integrity-core.test.ts
- docs/package.json
- packs.test.ts
- package.json
- devDependencies
- Params
- loader.ts
- json-schema.ts
- Commands
- RuleResult
- html.ts
- phase5-gate.mjs
- Privacy and integrity
- checks.test.ts
- formats.ts
- Specification (version 1.0)
- schemas.test.ts
- packs/tsconfig.src.json
- 0.1.0-alpha.0
- alpha-smoke.mjs
- worldcheck
- Reading a report
- cli/tsconfig.src.json
- integrity/tsconfig.src.json
- packs/tsconfig.json
- privacy/tsconfig.src.json
- report/tsconfig.src.json
- install-local.mjs
- eslint.config.js
- cli/tsconfig.json
- integrity/tsconfig.json
- Brazil General Data Protection Law (LGPD): skeleton
- Algeria Law 18-07 on personal data protection: technical checks
- EU General Data Protection Regulation: technical checks
- California Consumer Privacy Act (as amended by the CPRA): skeleton
- privacy/tsconfig.json
- report/tsconfig.json
- Library API
- 0.1.0-alpha.0
- 0.1.0-alpha.0
- 0.1.0-alpha.0
- Configuration file
- eslint@^10.17.0
- typescript@~6.0.3
- @worldcheck/integrity@workspace:*
- @worldcheck/privacy@workspace:*
- @worldcheck/quality@workspace:*
- @worldcheck/packs

## God Nodes (most connected - your core abstractions)
1. `Engine` - 57 edges
2. `RuleRegistry` - 45 edges
3. `JsonValue` - 31 edges
4. `Dataset` - 28 edges
5. `canonicalJson()` - 27 edges
6. `WorldCheckError` - 27 edges
7. `qualityRules()` - 26 edges
8. `parseJson()` - 24 edges
9. `UsageError` - 22 edges
10. `Parser` - 22 edges

## Surprising Connections (you probably didn't know these)
- `Options` --references--> `init()`  [INFERRED]
  docs/guide/cli.md → packages/cli/src/cli.ts
- `Hashing and fingerprints` --references--> `Sha256`  [INFERRED]
  docs/guide/privacy-integrity.md → packages/core/src/hash.ts
- `Using packs` --references--> `withPackPins()`  [INFERRED]
  docs/guide/rule-packs.md → packages/packs/src/run.ts
- `Findings (2026-12-21)` --references--> `worldcheck()`  [INFERRED]
  docs/adr/005-name.md → scripts/phase5-gate.mjs
- `Minor Changes` --references--> `worldcheck()`  [INFERRED]
  packages/cli/CHANGELOG.md → scripts/phase5-gate.mjs

## Import Cycles
- None detected.

## Communities (111 total, 15 thin omitted)

### Community 0 - "types.ts"
Cohesion: 0.09
Nodes (31): DEFAULT_MESSAGES, EngineOptions, OUTCOMES, RunSettings, summarizeContext(), FORBIDDEN_SEGMENTS, isPlainObject(), listFactKeys() (+23 more)

### Community 1 - "validate.ts"
Cohesion: 0.16
Nodes (22): ContextValidationError, RuleValidationError, ValidationIssue, FACT_KEY_PATTERN, isSemver(), checkString(), checkStringArray(), cloneJsonParameters() (+14 more)

### Community 2 - "ref_node_fs"
Cohesion: 0.12
Nodes (12): file, pkg, source, file, pkg, source, sources, srcDir (+4 more)

### Community 3 - "core/package.json"
Cohesion: 0.06
Nodes (41): description, devDependencies, ajv@^8.20.0, fast-check@^5.0.1, ts-json-schema-generator@^3.0.0, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+33 more)

### Community 4 - "canonicalJson"
Cohesion: 0.08
Nodes (30): RFC-2104, Dependencies, Determinism, Evaluator behavior, Execution controls, Inputs, Order of checks for each rule, Outcomes (+22 more)

### Community 5 - "scripts"
Cohesion: 0.11
Nodes (18): scripts, build, changeset, check, docs:dev, format, format:check, gate:alpha (+10 more)

### Community 6 - "registry.ts"
Cohesion: 0.25
Nodes (7): RuleRegistry, EvaluationContext, Rule, RuleId, SemVer, run(), run()

### Community 7 - "ci.yml"
Cohesion: 0.07
Nodes (29): name, runs-on, steps, name, runs-on, steps, strategy, concurrency (+21 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution (+11 more)

### Community 9 - "WorldCheckError"
Cohesion: 0.14
Nodes (12): deepFreeze(), positiveInteger(), topologicalOrder(), InvalidCheckError, MissingFactError, VersionPinError, WorldCheckError, datasetFingerprint() (+4 more)

### Community 10 - "tasks"
Cohesion: 0.12
Nodes (16): dependsOn, outputs, dependsOn, $schema, outputs, tasks, build, lint (+8 more)

### Community 11 - "Contributor Covenant Code of Conduct"
Cohesion: 0.15
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 12 - "Engine"
Cohesion: 0.14
Nodes (14): context, evaluate(), input, retention, rules, Engine, run(), setup() (+6 more)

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
Cohesion: 0.22
Nodes (18): Bound, checksumCheck, enumCheck, expressionCheck, formatCheck, keyText(), rangeCheck, referenceCheck (+10 more)

### Community 17 - "Security policy"
Cohesion: 0.40
Nodes (4): Reporting a vulnerability, Security model (summary), Security policy, Supported versions

### Community 18 - ".prettierrc.json"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

### Community 20 - "pnpm-workspace.yaml"
Cohesion: 0.50
Nodes (3): allowBuilds, esbuild, packages

### Community 21 - "phase3-gate.mjs"
Cohesion: 0.06
Nodes (44): RFC-4180, context, engine, engine, rules, createUtf8Decoder(), chunks(), csvDataset() (+36 more)

### Community 22 - "quality/package.json"
Cohesion: 0.06
Nodes (37): dependencies, @cfworker/json-schema@^4.1.9, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+29 more)

### Community 23 - ".evaluateRule"
Cohesion: 0.09
Nodes (17): copyReferences(), isRecord(), normalizeEvidence(), normalizeLocation(), Run, Semaphore, sortEvidence(), truncate() (+9 more)

### Community 24 - "config.ts"
Cohesion: 0.14
Nodes (18): Settings, DATASET_KEYS, DatasetConfig, FAIL_ON, isObject(), MAX_JSON_FILE_BYTES, oneOf(), optBool() (+10 more)

### Community 25 - "expression.ts"
Cohesion: 0.10
Nodes (23): Rules, BinaryOp, compare(), compileExpression(), describe(), equals(), evaluate(), evaluateBinary() (+15 more)

### Community 26 - "generate-schemas.mjs"
Cohesion: 0.29
Nodes (4): check, outDir, root, SCHEMA_TYPES

### Community 27 - "ref_vitest"
Cohesion: 0.12
Nodes (9): DeclarativeCheck, Finding, patients, stock, then, check(), clock(), records (+1 more)

### Community 28 - "engine.test.ts"
Cohesion: 0.25
Nodes (9): createEngine(), CodeRule, buildRules(), outcomes, specArb, sampleReport(), clock(), codeRule() (+1 more)

### Community 29 - "packs/src/index.ts"
Cohesion: 0.26
Nodes (14): DeclarativeRule, IsoDate, LifecycleStatus, Outcome, RuleSpec, PackTestResult, registerPack(), runPackTests() (+6 more)

### Community 30 - "Data quality: input, declarative rules and the quality package"
Cohesion: 0.25
Nodes (8): Data quality: input, declarative rules and the quality package, Declarative rules, Expressions, Field paths, JSON Schema, Regular expressions, Reports as text, `@worldcheck/quality`

### Community 31 - "README.md"
Cohesion: 0.17
Nodes (7): @worldcheck/core, License, @worldcheck/integrity, License, @worldcheck/privacy, License, @worldcheck/quality

### Community 32 - "format-report.ts"
Cohesion: 0.27
Nodes (10): detail(), evidenceLine(), formatReport(), FormatReportOptions, location(), SECTIONS, wrap(), EvaluationReport (+2 more)

### Community 33 - "gate.test.ts"
Cohesion: 0.60
Nodes (4): customers, fixedClock(), recordsPresent, retentionDefined

### Community 34 - "detect.ts"
Cohesion: 0.06
Nodes (57): CSV (streaming), JSON, Reading data, defineCheck(), NameMatcher, hmacSha256Hex(), Dataset, CategoryMatch (+49 more)

### Community 35 - "adr/README.md"
Cohesion: 0.04
Nodes (38): ADR-001: Node.js LTS first, with a portable core, Consequences, Context, Decision, ADR-002: Hybrid rule format, Consequences, Context, Decision (+30 more)

### Community 36 - "quality/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 37 - "packs/package.json"
Cohesion: 0.05
Nodes (46): dependencies, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3, vitest@^5.1.2 (+38 more)

### Community 38 - "quality/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 39 - "Get started"
Cohesion: 0.12
Nodes (17): 1. Install, 2. Add some data, 3. Check that WorldCheck can read it, 4. Run the checks, 5. Save an HTML report, 6. Supply facts and evaluate for a jurisdiction, 7. Keep the settings in a file, Get started (+9 more)

### Community 40 - "cli/package.json"
Cohesion: 0.05
Nodes (45): bin, worldcheck, dependencies, @worldcheck/core@workspace:^, @worldcheck/integrity@workspace:^, @worldcheck/packs@workspace:^, @worldcheck/privacy@workspace:^, @worldcheck/quality@workspace:^ (+37 more)

### Community 41 - "integrity/package.json"
Cohesion: 0.07
Nodes (35): dependencies, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3, vitest@^5.1.2 (+27 more)

### Community 42 - "privacy/package.json"
Cohesion: 0.07
Nodes (35): dependencies, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3, vitest@^5.1.2 (+27 more)

### Community 43 - "report/package.json"
Cohesion: 0.07
Nodes (35): dependencies, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3, vitest@^5.1.2 (+27 more)

### Community 44 - "registry.ts"
Cohesion: 0.18
Nodes (10): DependencyCycleError, DuplicateRuleError, ApplicabilityResult, assessApplicability(), RuleSelector, compareIdentifiers(), compareSemver(), parse() (+2 more)

### Community 45 - "0.1.0-alpha.0"
Cohesion: 0.22
Nodes (8): 0.1.0-alpha.0, 0.1.0-alpha.1, 0.1.0-alpha.2, Minor Changes, Patch Changes, Patch Changes, Patch Changes, @worldcheck/quality

### Community 46 - "@worldcheck/core"
Cohesion: 0.25
Nodes (7): 0.1.0-alpha.0, 0.1.0-alpha.1, 0.1.0-alpha.2, Minor Changes, Minor Changes, Minor Changes, @worldcheck/core

### Community 49 - "cli.ts"
Cohesion: 0.14
Nodes (27): buildContext(), buildEngine(), clockFrom(), Command, COMMANDS, datasetFromArg(), emit(), exitFor() (+19 more)

### Community 50 - "integrity/src/rules.ts"
Cohesion: 0.13
Nodes (22): ChecksumAlgorithm, nameTokens(), registerIntegrity(), checksumForField(), datePairs(), fieldValue(), findField(), InferredRelation (+14 more)

### Community 51 - "phase4-gate.mjs"
Cohesion: 0.10
Nodes (22): data, engine, facts, packs, BUILTIN_PACK_IDS, loadBuiltinPack(), withPackPins(), allRules (+14 more)

### Community 52 - "quality/src/rules.ts"
Cohesion: 0.21
Nodes (20): targetDatasets(), parseIsoTimestamp(), anyToken(), isBlank(), leavesOf(), topLevelFields(), matchesFormat(), dateFieldsOf() (+12 more)

### Community 53 - "audit.ts"
Cohesion: 0.21
Nodes (17): Audit records, From code, What a record holds, What it proves, and what it does not, verifyCommand(), EngineInfo, OutcomeCounts, OverallStatus (+9 more)

### Community 54 - "JsonValue"
Cohesion: 0.21
Nodes (14): forEachValue(), CompiledExpression, leafCache, FieldLeaf, formatKey(), isObject(), listLeaves(), ownValue() (+6 more)

### Community 55 - "core/src/index.ts"
Cohesion: 0.24
Nodes (13): DATA_CHECKS, EvaluateOptions, factCheck, cache, checkPatternSafety(), compileSafeRegex(), Frame, isSafePattern() (+5 more)

### Community 56 - "examples.md"
Cohesion: 0.12
Nodes (13): 1. Check a customer file, 2. Customers and orders: privacy and integrity, 3. One dataset, two jurisdictions, Examples, Example 2: customers and orders, privacy and integrity in one report, From code, With the command line, Example 1: check a customer file (+5 more)

### Community 57 - "cli/src/index.ts"
Cohesion: 0.15
Nodes (13): CliIo, EXIT, HELP, isFileError(), main(), parseFlags(), CONFIG_FILE_NAME, FailOn (+5 more)

### Community 58 - "integrity-core.test.ts"
Cohesion: 0.24
Nodes (14): CHECKSUM_ALGORITHMS, checksumValid(), compact(), gtinValid(), IBAN_LENGTHS, ibanValid(), isbn10Valid(), isbn13Valid() (+6 more)

### Community 59 - "docs/package.json"
Cohesion: 0.13
Nodes (13): description, devDependencies, vitepress@^1.6.4, license, name, private, scripts, build (+5 more)

### Community 60 - "packs.test.ts"
Cohesion: 0.22
Nodes (11): BUILTIN_PACK_FILES, LoadPackOptions, PackError, PackFiles, sealPack(), loadPackDirectory(), readText(), clock() (+3 more)

### Community 61 - "package.json"
Cohesion: 0.15
Nodes (12): description, @worldcheck/core@workspace:*, @worldcheck/packs@workspace:*, engines, node, @worldcheck/core, @worldcheck/packs, license (+4 more)

### Community 62 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, @changesets/cli@^3.2.0, prettier@^3.10.3, turbo@^2.11.17, @types/node@^24.19.5, @worldcheck/cli@workspace:*, @worldcheck/report@workspace:*, @types/node (+5 more)

### Community 63 - "Params"
Cohesion: 0.33
Nodes (3): Params, recordCountCheck, PathSegment

### Community 64 - "loader.ts"
Cohesion: 0.35
Nodes (12): canonicalHash(), checkManifest(), checkRules(), checkTests(), isObject(), isText(), loadPack(), OUTCOMES (+4 more)

### Community 66 - "json-schema.ts"
Cohesion: 0.24
Nodes (10): formatPath(), Draft, DRAFTS, jsonSchemaCheck, leafErrors(), pointerToSegments(), screenSchema(), WRAPPER_KEYWORDS (+2 more)

### Community 67 - "Commands"
Cohesion: 0.18
Nodes (11): check, Command line, Commands, evaluate, Exit codes, In CI, Input files, Options (+3 more)

### Community 68 - "RuleResult"
Cohesion: 0.20
Nodes (6): CheckDefinition, RuleExecutionContext, RuleResult, Severity, RuleSpec, Meta

### Community 69 - "html.ts"
Cohesion: 0.31
Nodes (10): escapeHtml(), evidenceTable(), findingHtml(), formatReportHtml(), HtmlReportOptions, location(), OUTCOME_LABEL, safeUrl() (+2 more)

### Community 70 - "phase5-gate.mjs"
Cohesion: 0.22
Nodes (9): base, check(), checkCommand(), outputs, page, RAW, root, started (+1 more)

### Community 71 - "Privacy and integrity"
Cohesion: 0.20
Nodes (10): Detecting personal data, Evidence model, Hashing and fingerprints, Integrity rules, Masking and pseudonymization, Privacy and integrity, Privacy rules, Manifest (`pack.json`) (+2 more)

### Community 72 - "checks.test.ts"
Cohesion: 0.31
Nodes (7): BUILTIN_CHECKS, check(), customers, orders, facts, run(), declarativeRule()

### Community 73 - "formats.ts"
Cohesion: 0.28
Nodes (6): COUNTRY_CODES, CURRENCY_CODES, FORMAT_NAMES, FormatName, isFormatName(), VALIDATORS

### Community 74 - "Specification (version 1.0)"
Cohesion: 0.25
Nodes (8): Contributing a pack, Facts, Integrity and pinning, Lifecycle, Rule packs, Specification (version 1.0), Tests (`tests.json`), Using packs

### Community 75 - "schemas.test.ts"
Cohesion: 0.25
Nodes (6): ajv, root, validateContextSchema, validateFinding, validateReport, validateRuleSchema

### Community 76 - "packs/tsconfig.src.json"
Cohesion: 0.25
Nodes (7): compilerOptions, resolveJsonModule, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 77 - "0.1.0-alpha.0"
Cohesion: 0.25
Nodes (7): 0.1.0-alpha.0, 0.1.0-alpha.1, Minor Changes, Minor Changes, Patch Changes, Patch Changes, @worldcheck/privacy

### Community 78 - "alpha-smoke.mjs"
Cohesion: 0.25
Nodes (4): app, packs, root, work

### Community 79 - "worldcheck"
Cohesion: 0.29
Nodes (5): 0.1.0-alpha.0, Minor Changes, @worldcheck/report, cliEntry(), worldcheck()

### Community 80 - "Reading a report"
Cohesion: 0.29
Nodes (7): A finding, HTML, JSON, Reading a report, The five outcomes, The header, The overall status

### Community 81 - "cli/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 82 - "integrity/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 83 - "packs/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, resolveJsonModule, types, extends, include, ../../tsconfig.base.json

### Community 84 - "privacy/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 85 - "report/tsconfig.src.json"
Cohesion: 0.29
Nodes (6): compilerOptions, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 86 - "install-local.mjs"
Cohesion: 0.38
Nodes (5): installLocal(), PACKAGES, quote(), root, run()

### Community 87 - "eslint.config.js"
Cohesion: 0.33
Nodes (5): noDynamicCode, @eslint/js@^10.0.1, typescript-eslint@^8.76.0, @eslint/js, typescript-eslint

### Community 88 - "cli/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 89 - "integrity/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 90 - "Brazil General Data Protection Law (LGPD): skeleton"
Cohesion: 0.33
Nodes (5): Brazil General Data Protection Law (LGPD): skeleton, Limits, Reviews, Rules, Sources

### Community 91 - "Algeria Law 18-07 on personal data protection: technical checks"
Cohesion: 0.33
Nodes (5): Algeria Law 18-07 on personal data protection: technical checks, Limits, Reviews, Rules, Sources

### Community 92 - "EU General Data Protection Regulation: technical checks"
Cohesion: 0.33
Nodes (5): EU General Data Protection Regulation: technical checks, Limits, Reviews, Rules, Sources

### Community 93 - "California Consumer Privacy Act (as amended by the CPRA): skeleton"
Cohesion: 0.33
Nodes (5): California Consumer Privacy Act (as amended by the CPRA): skeleton, Limits, Reviews, Rules, Sources

### Community 94 - "privacy/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 95 - "report/tsconfig.json"
Cohesion: 0.33
Nodes (5): compilerOptions, types, extends, include, ../../tsconfig.base.json

### Community 96 - "Library API"
Cohesion: 0.40
Nodes (5): A complete run, Jurisdiction packs, Library API, Reproducibility, Your own rules

### Community 97 - "0.1.0-alpha.0"
Cohesion: 0.40
Nodes (4): 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/cli

### Community 98 - "0.1.0-alpha.0"
Cohesion: 0.40
Nodes (4): 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/integrity

### Community 99 - "0.1.0-alpha.0"
Cohesion: 0.40
Nodes (4): 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/packs

## Knowledge Gaps
- **16 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `RFC-2104`, `RFC-4180`, `../../tsconfig.base.json` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 683 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Dataset` connect `detect.ts` to `types.ts`, `gate.test.ts`, `json-schema.ts`, `checks.test.ts`, `WorldCheckError`, `checks.ts`, `cli.ts`, `integrity/src/rules.ts`, `quality/src/rules.ts`, `phase3-gate.mjs`, `JsonValue`, `.evaluateRule`, `integrity-core.test.ts`, `ref_vitest`, `packs/src/index.ts`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `RFC-2104` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0945945945945946 - nodes in this community are weakly interconnected._
- **Why does `Reading data` connect `detect.ts` to `Data quality: input, declarative rules and the quality package`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `ref_node_fs` be split into smaller, more focused modules?**
  _Cohesion score 0.125 - nodes in this community are weakly interconnected._
- **Why does `Data quality: input, declarative rules and the quality package` connect `Data quality: input, declarative rules and the quality package` to `detect.ts`, `README.md`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `core/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05574912891986063 - nodes in this community are weakly interconnected._