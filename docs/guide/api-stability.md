# API stability

From 1.0.0, WorldCheck follows [semantic versioning](https://semver.org). This page says what that promise covers.

## Stable

A breaking change to anything below needs a new major version.

- **Report format.** The JSON report (`schemaVersion` 1.0), its JSON Schema in `@worldcheck/core/schemas/`, the five outcomes (`pass`, `fail`, `unknown`, `not_assessed`, `not_applicable`), the overall statuses and the reason codes. New optional fields and new reason codes can come in a minor release, so a reader must ignore fields it doesn't know.
- **Rule formats.** The declarative rule format, the built-in check types and their parameters, the expression language and the rule pack format (`specVersion` 1.0).
- **Command line.** Command names, flags, exit codes (0, 1, 2, 3) and the keys of `worldcheck.config.json`. The text output is for people and can change; scripts should read the JSON report.
- **Audit records.** `auditVersion` 1.0 and how `reportHash` and `recordHash` are computed.
- **Package entry points** (the package root of each one):

| Package                 | Stable exports                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@worldcheck/core`      | The contract types; `Engine`, `createEngine`, `RuleRegistry`; the error classes; `validateRule`, `validateContext`; `DISCLAIMER`, `overallStatus`, `explainStatus`, `summarize`, `formatReport`; `parseJson`, `jsonDataset`, `csvDataset`, `InputError`, `DEFAULT_LIMITS`; paths, masking, hashing, checksums, formats, safe regex, facts, semver and `canonicalJson` helpers |
| `@worldcheck/quality`   | `registerQuality`, `qualityRules`, `QUALITY_RULE_IDS`, `jsonSchemaCheck`, `screenSchema`                                                                                                                                                                                                                                                                                      |
| `@worldcheck/privacy`   | `registerPrivacy`, `privacyRules`, `detectPersonalData`, `maskDataset`, `maskFor`, `pseudonymize`, the categories and classification types                                                                                                                                                                                                                                    |
| `@worldcheck/integrity` | `registerIntegrity`, `integrityRules`, `INTEGRITY_RULE_IDS`                                                                                                                                                                                                                                                                                                                   |
| `@worldcheck/packs`     | `loadPack`, `loadBuiltinPack`, `registerPack`, `runPackTests`, `withPackPins`, `sealPack`, `packDigest`, `PackError`; `loadPackDirectory` from `@worldcheck/packs/node`                                                                                                                                                                                                       |
| `@worldcheck/report`    | `formatReportHtml`, `createAuditRecord`, `verifyAuditRecord`, `verifyAuditChain`, `reportHash`, `AUDIT_STATEMENT`                                                                                                                                                                                                                                                             |

## Experimental

These can change in a minor release. The changelog will say so.

- **`@worldcheck/core/extend`**: the building blocks the domain packages use to define check types (`defineCheck`, `Tally`, `Params`, `DATA_CHECKS`, `BUILTIN_CHECKS`), field-name helpers (`nameTokens`, `leavesOf`, `topLevelFields`), fact-condition helpers, the expression compiler, the low-level CSV row parser and the incremental `Sha256` class. Use them to write your own domain package, and pin the core version when you do.
- **Heuristic helpers** marked `@experimental` in their documentation: `detectCached`, `looksLikeCardNumber` and `looksLikePhone` in privacy; `inferRelations`, `checksumForField`, `datePairs` and `totalsFields` in integrity.
- **`main()` from `@worldcheck/cli`**, the programmatic way to run the command line. The command line itself is stable.

## What a rule result promises

Rule versions are separate from package versions. A rule can change what it reports in a minor release of its package, and its own `version` then changes, so a report always says which rule version produced each finding. To get identical results across upgrades, pin rule versions (`pins.rules`) and rule packs (`packPins` in the config).

Detection heuristics, such as personal-data detection, may get better in minor releases. Those changes can move a finding from `pass` to `fail` or back. They are listed in the changelog.

Outcomes are technical evaluations of data against rules. No version of WorldCheck promises that a `pass` means legal compliance.
