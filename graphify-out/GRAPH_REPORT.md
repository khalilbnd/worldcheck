# Graph Report - worldcheck  (2026-12-22)

## Corpus Check
- 251 files · ~117,001 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 7, .csv 3)

## Summary
- 1999 nodes · 4097 edges · 148 communities (130 shown, 18 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 316 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1a0043b6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- types.ts
- validate.ts
- ref_node_fs
- core/package.json
- extend.ts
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
- Threat model
- .prettierrc.json
- .changeset/README.md
- pnpm-workspace.yaml
- input-json.ts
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
- Params
- 0.1.0-alpha.0
- Major Changes
- cli.ts
- integrity/src/rules.ts
- phase4-gate.mjs
- quality/src/rules.ts
- audit.ts
- JsonValue
- core/src/index.ts
- examples.md
- main
- devDependencies
- docs/package.json
- packs.test.ts
- package.json
- devDependencies
- Params
- loader.ts
- builtin.ts
- dist-tag
- Commands
- RuleResult
- html.ts
- phase5-gate.mjs
- Privacy and integrity
- phase3-gate.mjs
- formats.ts
- CONTRIBUTING.md
- schemas.test.ts
- packs/tsconfig.src.json
- .fact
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
- Parser
- Configuration file
- phase6-gate.mjs
- bench.mjs
- @worldcheck/integrity@workspace:*
- body
- @worldcheck/quality@workspace:*
- attributes
- api-stability.md
- body
- updates
- Evaluator behavior
- Governance
- exports
- create-starter-issues.mjs
- Contributing to WorldCheck
- scripts
- security-scan.mjs
- evaluate.mjs
- bench-worker.mjs
- worldcheck
- hash.ts
- privacy-integrity.md
- phase1-gate.mjs
- facts.ts
- WorldCheck
- ref_node_child_process
- ref_node_url
- Roadmap
- 1.0.0-rc.1 (unreleased)
- ADR-005: Project name
- contact_links
- Checking data the way you check code
- seal-packs.mjs
- Audit records
- Security review
- 02-values-mojibake.md
- 03-language-codes.md
- 06-booleans-consistent.md
- PULL_REQUEST_TEMPLATE.md
- prettier@^3.10.3
- @worldcheck/core@workspace:*
- @worldcheck/packs@workspace:*
- @worldcheck/report@workspace:*
- @vitest/coverage-v8@^5.1.2

## God Nodes (most connected - your core abstractions)
1. `Engine` - 59 edges
2. `RuleRegistry` - 47 edges
3. `Stable` - 41 edges
4. `JsonValue` - 31 edges
5. `parseJson()` - 30 edges
6. `canonicalJson()` - 28 edges
7. `Dataset` - 28 edges
8. `qualityRules()` - 28 edges
9. `WorldCheckError` - 27 edges
10. `Params` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Options` --references--> `init()`  [INFERRED]
  docs/guide/cli.md → packages/cli/src/cli.ts
- `Determinism` --references--> `canonicalJson()`  [INFERRED]
  docs/architecture/evaluator.md → packages/core/src/canonical-json.ts
- `Hashing and fingerprints` --references--> `Sha256`  [INFERRED]
  docs/guide/privacy-integrity.md → packages/core/src/hash.ts
- `Found and fixed in this review` --references--> `parseJson()`  [INFERRED]
  docs/guide/security-review.md → packages/core/src/input-json.ts
- `Entry points` --references--> `loadPack()`  [INFERRED]
  SECURITY.md → packages/packs/src/loader.ts

## Import Cycles
- None detected.

## Communities (148 total, 18 thin omitted)

### Community 0 - "types.ts"
Cohesion: 0.09
Nodes (19): HostAbortController, DISCLAIMER, REVIEW_REASONS, STATUS_EXPLANATIONS, summarize(), AbortSignalLike, Applicability, ContextSummary (+11 more)

### Community 1 - "validate.ts"
Cohesion: 0.22
Nodes (17): ContextValidationError, RuleValidationError, ValidationIssue, isSemver(), checkString(), checkStringArray(), cloneJsonParameters(), deepFreeze() (+9 more)

### Community 2 - "ref_node_fs"
Cohesion: 0.11
Nodes (13): file, pkg, source, file, pkg, source, sources, srcDir (+5 more)

### Community 3 - "core/package.json"
Cohesion: 0.14
Nodes (13): description, engines, node, files, keywords, license, main, module (+5 more)

### Community 4 - "extend.ts"
Cohesion: 0.21
Nodes (16): canonicalJson(), serialize(), DATA_CHECKS, conditionalFactResult(), describe(), evaluateFactCondition(), factCheck, FactCondition (+8 more)

### Community 5 - "scripts"
Cohesion: 0.10
Nodes (20): scripts, bench, build, changeset, check, docs:dev, format, format:check (+12 more)

### Community 6 - "registry.ts"
Cohesion: 0.19
Nodes (9): VersionPinError, RuleSelector, compareIdentifiers(), compareSemver(), parse(), ParsedSemver, Rule, RuleId (+1 more)

### Community 7 - "ci.yml"
Cohesion: 0.07
Nodes (30): name, runs-on, steps, name, runs-on, steps, strategy, concurrency (+22 more)

### Community 8 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, declaration, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, isolatedModules, lib, module, moduleResolution (+11 more)

### Community 9 - "WorldCheckError"
Cohesion: 0.22
Nodes (5): positiveInteger(), DependencyCycleError, DuplicateRuleError, InvalidCheckError, WorldCheckError

### Community 10 - "tasks"
Cohesion: 0.12
Nodes (16): dependsOn, outputs, dependsOn, $schema, outputs, tasks, build, lint (+8 more)

### Community 11 - "Contributor Covenant Code of Conduct"
Cohesion: 0.17
Nodes (12): 1. Correction, 2. Warning, 3. Temporary Ban, 4. Permanent Ban, Attribution, Contributor Covenant Code of Conduct, Enforcement, Enforcement Guidelines (+4 more)

### Community 12 - "Engine"
Cohesion: 0.29
Nodes (13): evaluate(), Engine, RuleRegistry, check(), run(), setup(), run(), sampleReport() (+5 more)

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
Cohesion: 0.17
Nodes (19): Bound, checksumCheck, enumCheck, expressionCheck, formatCheck, keyText(), rangeCheck, referenceCheck (+11 more)

### Community 17 - "Threat model"
Cohesion: 0.25
Nodes (8): Assets, Attacker goals and controls, Entry points, Known limits, Reporting a vulnerability, Security policy, Supported versions, Threat model

### Community 18 - ".prettierrc.json"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

### Community 20 - "pnpm-workspace.yaml"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, overrides, vite@<6.4.6, packages

### Community 21 - "input-json.ts"
Cohesion: 0.11
Nodes (22): RFC-4180, createUtf8Decoder(), chunks(), CsvOptions, CsvRow, inferValue(), makeHeader(), TextSource (+14 more)

### Community 22 - "quality/package.json"
Cohesion: 0.06
Nodes (37): dependencies, @cfworker/json-schema@^4.1.9, @worldcheck/core@workspace:^, description, devDependencies, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3 (+29 more)

### Community 23 - ".evaluateRule"
Cohesion: 0.08
Nodes (31): copyReferences(), deepFreeze(), DEFAULT_MESSAGES, EngineOptions, isRecord(), normalizeEvidence(), normalizeLocation(), OUTCOMES (+23 more)

### Community 24 - "config.ts"
Cohesion: 0.10
Nodes (27): CliIo, EXIT, HELP, Settings, CONFIG_FILE_NAME, DATASET_KEYS, DatasetConfig, FAIL_ON (+19 more)

### Community 25 - "expression.ts"
Cohesion: 0.11
Nodes (21): BinaryOp, compare(), CompiledExpression, compileExpression(), equals(), evaluate(), evaluateBinary(), evaluateCall() (+13 more)

### Community 26 - "generate-schemas.mjs"
Cohesion: 0.25
Nodes (6): ts-json-schema-generator@^3.0.0, check, outDir, root, SCHEMA_TYPES, ts-json-schema-generator

### Community 27 - "ref_vitest"
Cohesion: 0.10
Nodes (13): BUILTIN_CHECKS, DeclarativeCheck, Finding, customers, orders, facts, patients, stock (+5 more)

### Community 28 - "engine.test.ts"
Cohesion: 0.14
Nodes (15): createEngine(), CodeRule, Outcome, RuleMetadata, buildRules(), outcomes, RuleSpec, specArb (+7 more)

### Community 29 - "packs/src/index.ts"
Cohesion: 0.27
Nodes (13): DeclarativeRule, IsoDate, LifecycleStatus, PackTestResult, registerPack(), runPackTests(), withPackPins(), LoadedPack (+5 more)

### Community 30 - "Data quality: input, declarative rules and the quality package"
Cohesion: 0.18
Nodes (11): CSV (streaming), Data quality: input, declarative rules and the quality package, Declarative rules, Expressions, Field paths, JSON, JSON Schema, Reading data (+3 more)

### Community 31 - "README.md"
Cohesion: 0.17
Nodes (6): @worldcheck/core, License, @worldcheck/packs, License, @worldcheck/quality, @worldcheck/report

### Community 32 - "format-report.ts"
Cohesion: 0.31
Nodes (9): detail(), evidenceLine(), formatReport(), FormatReportOptions, location(), SECTIONS, wrap(), Evidence (+1 more)

### Community 33 - "gate.test.ts"
Cohesion: 0.60
Nodes (4): customers, fixedClock(), recordsPresent, retentionDefined

### Community 34 - "detect.ts"
Cohesion: 0.06
Nodes (59): CHECKSUM_ALGORITHMS, ChecksumAlgorithm, checksumValid(), compact(), gtinValid(), IBAN_LENGTHS, ibanValid(), isbn10Valid() (+51 more)

### Community 35 - "adr/README.md"
Cohesion: 0.05
Nodes (33): ADR-001: Node.js LTS first, with a portable core, Consequences, Context, Decision, ADR-002: Hybrid rule format, Consequences, Context, Decision (+25 more)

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
Cohesion: 0.25
Nodes (8): 1. Install, 2. Add some data, 4. Run the checks, 5. Save an HTML report, 6. Supply facts and evaluate for a jurisdiction, 7. Keep the settings in a file, Get started, Next steps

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

### Community 44 - "Params"
Cohesion: 0.19
Nodes (24): Breaking, Major Changes, defineCheck(), Params, Tally, fingerprintRecords(), Sha256, toBytes() (+16 more)

### Community 45 - "0.1.0-alpha.0"
Cohesion: 0.18
Nodes (10): 0.1.0-alpha.0, 0.1.0-alpha.1, 0.1.0-alpha.2, 1.0.0-rc.1, Minor Changes, Patch Changes, Patch Changes, Patch Changes (+2 more)

### Community 46 - "Major Changes"
Cohesion: 0.25
Nodes (7): 0.1.0-alpha.0, 0.1.0-alpha.1, 1.0.0-rc.1, Major Changes, Minor Changes, Minor Changes, @worldcheck/core

### Community 49 - "cli.ts"
Cohesion: 0.16
Nodes (29): buildContext(), buildEngine(), checkPackPins(), clockFrom(), Command, COMMANDS, datasetFromArg(), emit() (+21 more)

### Community 50 - "integrity/src/rules.ts"
Cohesion: 0.13
Nodes (25): Experimental, nameTokens(), topLevelFields(), datasetFingerprint(), registerIntegrity(), checksumForField(), dateFieldsOf(), datePairs() (+17 more)

### Community 51 - "phase4-gate.mjs"
Cohesion: 0.13
Nodes (13): BUILTIN_PACK_FILES, allRules, applicable(), byPack, data, dzSources, euSources, euTransfer (+5 more)

### Community 52 - "quality/src/rules.ts"
Cohesion: 0.15
Nodes (23): Done when, How to build it, The rule, targetDatasets(), parseIsoTimestamp(), anyToken(), isBlank(), leavesOf() (+15 more)

### Community 53 - "audit.ts"
Cohesion: 0.22
Nodes (18): canonicalHash(), EngineInfo, EvaluationReport, OutcomeCounts, OverallStatus, AUDIT_STATEMENT, AuditRecord, AuditVerification (+10 more)

### Community 54 - "JsonValue"
Cohesion: 0.14
Nodes (23): forEachValue(), fieldCache, leafCache, tokenCache, FieldLeaf, formatKey(), formatPath(), isObject() (+15 more)

### Community 55 - "core/src/index.ts"
Cohesion: 0.16
Nodes (18): EvaluateOptions, explainStatus(), overallStatus(), cache, checkPatternSafety(), compileSafeRegex(), Frame, isSafePattern() (+10 more)

### Community 56 - "examples.md"
Cohesion: 0.12
Nodes (13): 1. Check a customer file, 2. Customers and orders: privacy and integrity, 3. One dataset, two jurisdictions, Examples, Example 2: customers and orders, privacy and integrity in one report, From code, With the command line, Example 1: check a customer file (+5 more)

### Community 57 - "main"
Cohesion: 0.20
Nodes (8): isFileError(), main(), parseFlags(), cli(), Each release, If something goes wrong, One-time setup, Releasing

### Community 58 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, ajv@^8.20.0, fast-check@^5.0.1, tsdown@^0.23.11, @types/node@^24.19.5, typescript@~6.0.3, vitest@^5.1.2, tsdown (+5 more)

### Community 59 - "docs/package.json"
Cohesion: 0.13
Nodes (13): description, devDependencies, vitepress@^1.6.4, license, name, private, scripts, build (+5 more)

### Community 60 - "packs.test.ts"
Cohesion: 0.27
Nodes (13): Stable, Results by threat, parseJson(), loadPack(), packDigest(), PackError, parse(), satisfiesRange() (+5 more)

### Community 61 - "package.json"
Cohesion: 0.15
Nodes (12): description, rolldown@1.5.1, typescript@~6.0.3, engines, node, typescript, license, name (+4 more)

### Community 62 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, @changesets/cli@^3.2.0, eslint@^10.17.0, turbo@^2.11.17, @types/node@^24.19.5, @worldcheck/cli@workspace:*, @worldcheck/privacy@workspace:*, @types/node (+5 more)

### Community 64 - "loader.ts"
Cohesion: 0.46
Nodes (7): checkManifest(), checkRules(), checkTests(), isObject(), isText(), OUTCOMES, STATUS_ORDER

### Community 66 - "dist-tag"
Cohesion: 0.06
Nodes (34): default, description, options, required, type, default, description, required (+26 more)

### Community 67 - "Commands"
Cohesion: 0.18
Nodes (11): check, Command line, Commands, evaluate, Exit codes, In CI, Input files, Options (+3 more)

### Community 68 - "RuleResult"
Cohesion: 0.29
Nodes (6): CheckDefinition, RuleResult, Severity, RuleSpec, RuleSpec, Meta

### Community 69 - "html.ts"
Cohesion: 0.31
Nodes (10): escapeHtml(), evidenceTable(), findingHtml(), formatReportHtml(), HtmlReportOptions, location(), OUTCOME_LABEL, safeUrl() (+2 more)

### Community 70 - "phase5-gate.mjs"
Cohesion: 0.22
Nodes (9): base, check(), checkCommand(), outputs, page, RAW, root, started (+1 more)

### Community 71 - "Privacy and integrity"
Cohesion: 0.11
Nodes (18): Detecting personal data, Evidence model, Hashing and fingerprints, Integrity rules, Masking and pseudonymization, Privacy and integrity, Privacy rules, Contributing a pack (+10 more)

### Community 72 - "phase3-gate.mjs"
Cohesion: 0.09
Nodes (22): context, engine, engine, rules, csvDataset(), clock(), engine(), registerPrivacy() (+14 more)

### Community 73 - "formats.ts"
Cohesion: 0.28
Nodes (6): COUNTRY_CODES, CURRENCY_CODES, FORMAT_NAMES, FormatName, isFormatName(), VALIDATORS

### Community 74 - "CONTRIBUTING.md"
Cohesion: 0.08
Nodes (18): Done when, How to build it, The rule, Done when, How to build it, The rule, Done when, How to build it (+10 more)

### Community 75 - "schemas.test.ts"
Cohesion: 0.25
Nodes (6): ajv, root, validateContextSchema, validateFinding, validateReport, validateRuleSchema

### Community 76 - "packs/tsconfig.src.json"
Cohesion: 0.25
Nodes (7): compilerOptions, resolveJsonModule, rootDir, types, extends, include, ../../tsconfig.base.json

### Community 77 - ".fact"
Cohesion: 0.12
Nodes (13): 0.1.0-alpha.2, Minor Changes, 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/packs, 0.1.0-alpha.0, 0.1.0-alpha.1 (+5 more)

### Community 78 - "alpha-smoke.mjs"
Cohesion: 0.25
Nodes (4): app, packs, root, work

### Community 79 - "worldcheck"
Cohesion: 0.33
Nodes (5): 0.1.0-alpha.0, 1.0.0-rc.1, Minor Changes, Patch Changes, @worldcheck/report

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
Cohesion: 0.29
Nodes (6): 0.1.0-alpha.0, 1.0.0-rc.1, Minor Changes, Patch Changes, Patch Changes, @worldcheck/cli

### Community 98 - "0.1.0-alpha.0"
Cohesion: 0.40
Nodes (4): 0.1.0-alpha.0, Minor Changes, Patch Changes, @worldcheck/integrity

### Community 100 - "Configuration file"
Cohesion: 0.67
Nodes (3): Configuration file, Facts, Locking rule packs

### Community 101 - "phase6-gate.mjs"
Cohesion: 0.13
Nodes (14): check(), example, fail(), failures, issues, labelled, ok(), PACKAGES (+6 more)

### Community 102 - "bench.mjs"
Cohesion: 0.13
Nodes (13): BUDGETS, COUNTRIES, CURRENCIES, FIRST, generate(), hw, LAST, WORKER (+5 more)

### Community 104 - "body"
Cohesion: 0.13
Nodes (14): description, label, options, render, body, attributes, id, type (+6 more)

### Community 106 - "attributes"
Cohesion: 0.13
Nodes (14): description, label, options, render, value, body, attributes, id (+6 more)

### Community 111 - "api-stability.md"
Cohesion: 0.15
Nodes (10): API stability, What a rule result promises, Benchmarks, Budgets, Large files, Run them yourself, Help wanted, Since the alphas (+2 more)

### Community 112 - "body"
Cohesion: 0.14
Nodes (13): description, label, render, value, body, attributes, id, type (+5 more)

### Community 113 - "updates"
Cohesion: 0.17
Nodes (11): dependency-type, update-types, dev-tooling, interval, updates, directory, groups, open-pull-requests-limit (+3 more)

### Community 114 - "Evaluator behavior"
Cohesion: 0.20
Nodes (10): Dependencies, Determinism, Evaluator behavior, Execution controls, Inputs, Order of checks for each rule, Outcomes, Overall status (+2 more)

### Community 115 - "Governance"
Cohesion: 0.20
Nodes (10): Changing this document, Code of conduct, Current maintainers, Decisions, Governance, Lifecycle, Reporting a rule correction, Roles (+2 more)

### Community 116 - "exports"
Cohesion: 0.20
Nodes (10): exports, ./extend, ./package.json, ./schemas/*, import, require, default, types (+2 more)

### Community 117 - "create-starter-issues.mjs"
Cohesion: 0.20
Nodes (7): create, DIR, existing, issues, LABELS, ROOT, tmp

### Community 118 - "Contributing to WorldCheck"
Cohesion: 0.22
Nodes (9): A data quality, privacy or integrity rule, A rule in a jurisdiction pack, Contributing to WorldCheck, Licence, Pull requests, Setting up, The rules every change keeps, Ways to help (+1 more)

### Community 119 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, gate, lint, schemas, sync-version, test, test:coverage (+1 more)

### Community 120 - "security-scan.mjs"
Cohesion: 0.22
Nodes (8): file(), files(), FORBIDDEN, PACKAGES, problems, ROOT, runtime, thirdParty

### Community 121 - "evaluate.mjs"
Cohesion: 0.29
Nodes (7): data, engine, facts, packs, BUILTIN_PACK_IDS, loadBuiltinPack(), packs

### Community 122 - "bench-worker.mjs"
Cohesion: 0.25
Nodes (6): domains, engine, [file, domainList], t0, t1, t2

### Community 123 - "worldcheck"
Cohesion: 0.33
Nodes (6): 3. Check that WorldCheck can read it, @worldcheck/cli, validate(), Status, cliEntry(), worldcheck()

### Community 124 - "hash.ts"
Cohesion: 0.29
Nodes (5): RFC-2104, fingerprints, INITIAL, K, sha256Hex()

### Community 125 - "privacy-integrity.md"
Cohesion: 0.29
Nodes (4): License, @worldcheck/integrity, License, @worldcheck/privacy

### Community 126 - "phase1-gate.mjs"
Cohesion: 0.29
Nodes (4): context, input, retention, rules

### Community 127 - "facts.ts"
Cohesion: 0.33
Nodes (6): summarizeContext(), FACT_KEY_PATTERN, FORBIDDEN_SEGMENTS, isPlainObject(), listFactKeys(), JsonObject

### Community 128 - "WorldCheck"
Cohesion: 0.29
Nodes (7): Contributing, Development, Documentation, License, Principles, Quick look, WorldCheck

### Community 129 - "ref_node_child_process"
Cohesion: 0.29
Nodes (4): DEV_ONLY, PERMISSIVE, problems, summary

### Community 130 - "ref_node_url"
Cohesion: 0.29
Nodes (4): BUDGETS_KIB, problems, ROOT, rows

### Community 131 - "Roadmap"
Cohesion: 0.29
Nodes (6): 1.0: now, 1.x: months 1 to 3, Later, Months 4 to 6, Not planned, Roadmap

### Community 132 - "1.0.0-rc.1 (unreleased)"
Cohesion: 0.33
Nodes (6): 0.1.0-alpha (never published), 1.0.0-rc.1 (unreleased), Added, Changed, Changelog, Security

### Community 133 - "ADR-005: Project name"
Cohesion: 0.33
Nodes (5): ADR-005: Project name, Consequences, Context, Decision, Findings (2026-12-21)

### Community 134 - "contact_links"
Cohesion: 0.33
Nodes (5): blank_issues_enabled, contact_links, about, name, url

### Community 135 - "Checking data the way you check code"
Cohesion: 0.40
Nodes (4): Checking data the way you check code, Jurisdiction packs, honestly labelled, Try it, What makes it different

### Community 136 - "seal-packs.mjs"
Cohesion: 0.50
Nodes (4): cell(), check, readme(), root

### Community 137 - "Audit records"
Cohesion: 0.50
Nodes (4): Audit records, From code, What a record holds, What it proves, and what it does not

### Community 138 - "Security review"
Cohesion: 0.50
Nodes (4): Decisions, Found and fixed in this review, Security review, What is still open

### Community 139 - "02-values-mojibake.md"
Cohesion: 0.50
Nodes (3): Done when, How to build it, The rule

### Community 140 - "03-language-codes.md"
Cohesion: 0.50
Nodes (3): Done when, How to build it, The rule

### Community 141 - "06-booleans-consistent.md"
Cohesion: 0.50
Nodes (3): Done when, How to build it, The rule

## Knowledge Gaps
- **16 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `RFC-2104`, `RFC-4180`, `../../tsconfig.base.json` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 885 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `rolldown` connect `package.json` to `ref_node_fs`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Are the 40 inferred relationships involving `Stable` (e.g. with `canonicalJson()` and `.pass()`) actually correct?**
  _`Stable` has 40 INFERRED edges - model-reasoned connections that need verification._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `RFC-2104` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09420289855072464 - nodes in this community are weakly interconnected._
- **Why does `API stability` connect `api-stability.md` to `integrity/src/rules.ts`, `packs.test.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `ref_node_fs` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._
- **Why does `Stable` connect `packs.test.ts` to `types.ts`, `validate.ts`, `extend.ts`, `Engine`, `checks.ts`, `input-json.ts`, `engine.test.ts`, `packs/src/index.ts`, `format-report.ts`, `detect.ts`, `integrity/src/rules.ts`, `quality/src/rules.ts`, `audit.ts`, `JsonValue`, `core/src/index.ts`, `html.ts`, `phase3-gate.mjs`, `api-stability.md`, `evaluate.mjs`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._