# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's private vulnerability reporting ("Report a vulnerability" on the repository's Security tab). Do not open a public issue.

You can expect an acknowledgement within 7 days and an assessment within 14 days. Please include steps to reproduce, the affected versions and, if you can, a minimal input with made-up values. We credit reporters in the release notes unless you ask us not to.

## Supported versions

| Version    | Fixes                                  |
| ---------- | -------------------------------------- |
| 1.x        | Security fixes and bug fixes           |
| 1.0.0-rc.x | Security fixes until 1.0.0 is released |
| 0.x alpha  | None; upgrade to 1.x                   |

## Threat model

WorldCheck reads data that may be sensitive and, often, untrusted: files from customers, exports from other systems, rule packs written by other people. It runs in a developer's terminal, in CI, or inside an application as a library. It has no server, no account and no network access.

### Assets

1. **The data being checked.** It may hold personal data, payment cards and government identifiers. It must not leak into reports, logs, error messages or anywhere else.
2. **The integrity of results.** A report must reflect the data, rules and context it names. A wrong `pass` is the worst outcome, because people may act on it.
3. **The host running WorldCheck.** A developer machine, CI runner or application server. Input or rule packs must not run code on it, read other files or exhaust it.
4. **Trust in the audit trail.** Audit records must show tampering with a report, and must not claim more than they prove.

### Entry points

| Entry point                                                                       | Trust                                          |
| --------------------------------------------------------------------------------- | ---------------------------------------------- |
| Input files: CSV, TSV and JSON datasets                                           | Untrusted                                      |
| Rule packs loaded with `--pack` or `loadPack`                                     | Untrusted                                      |
| Declarative rule files (`--rules`), including expressions and regular expressions | Untrusted                                      |
| Facts files and evaluation context                                                | Untrusted                                      |
| Saved reports and audit logs read by `report` and `verify`                        | Untrusted                                      |
| `worldcheck.config.json` and command-line flags                                   | Trusted: chosen by the person running the tool |
| TypeScript rules and packages the user installs                                   | Trusted: code the user chose to run            |

### Attacker goals and controls

| Attacker goal                                       | How it could be tried                                                  | Controls                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run code on the host                                | A rule pack or rule file with code in it                               | Rules and packs are data. There is no `eval`, `new Function` or dynamic `import()` anywhere: lint bans them in source, and `scripts/security-scan.mjs` checks the built packages and their runtime dependency on every pull request. Expressions are parsed and interpreted, never compiled to code. TypeScript rules load only from packages the user installs. |
| Freeze the process (ReDoS)                          | A regular expression with nested repetition in a rule; long values     | Patterns are screened before use: nested repetition, repeated groups with alternation, back-references and look-arounds are rejected. Patterns are at most 500 characters, and run only on values up to 10,000 characters. Each rule has a time limit (10 seconds in the library, one minute in the CLI), which built-in rules check as they loop over records.  |
| Exhaust memory or stack                             | Huge files, deep nesting, millions of columns, long fields             | Limits: 256 MiB per JSON file, nesting depth 64, 5,000,000 records per dataset, 10,000 columns and 1 MiB per CSV field. CSV is read as a stream. Expressions are limited in length, tokens and depth.                                                                                                                                                            |
| Change how the engine behaves (prototype pollution) | `__proto__`, `constructor` or `prototype` keys in data, packs or facts | JSON is parsed into null-prototype objects; those keys are refused in input, rule parameters, facts and CSV headers.                                                                                                                                                                                                                                             |
| Extract sensitive values                            | Values echoed in reports, evidence, error messages or logs             | Reports carry field paths and masked values only. There is no option to include raw values. Rule error messages are hidden unless `exposeErrorMessages` is set. JSON parse errors report a position, never the text around it. The HTML report escapes every value. No telemetry.                                                                                |
| Run script in someone's browser                     | Values crafted to break out of the HTML report                         | Every value is escaped; links are limited to `http(s)`; a Content Security Policy blocks all scripts and network loads; the report has no JavaScript at all.                                                                                                                                                                                                     |
| Get a `pass` that isn't earned                      | Leave out context, break a rule, hit a timeout                         | Missing context gives `unknown`. A rule error or timeout gives `not_assessed`. Draft rules don't run unless asked for, and reports warn when they did. Every report says it is not legal advice.                                                                                                                                                                 |
| Swap a rule pack for a modified one                 | Edit a pack's files, or ship a look-alike pack                         | Each pack has a SHA-256 digest over its manifest, rules and tests, checked on load. Reports and audit records name the pack version and digest. `packPins` in the config refuses a pack whose version or digest differs.                                                                                                                                         |
| Change a report after the fact                      | Edit the JSON report or the audit log                                  | Audit records hash the report and chain to the previous record. `worldcheck verify` detects a changed report or a broken chain. Someone who can rewrite the whole log can rebuild the chain; keep a copy of the latest record hash elsewhere.                                                                                                                    |
| Overstate what a hash proves                        | Present an audit record as proof that the data is true                 | Every audit record carries a statement, and the docs say, that it proves the record was not changed, not that the data or events were true.                                                                                                                                                                                                                      |
| Compromise a dependency                             | A malicious release of a dependency                                    | One third-party runtime dependency (`@cfworker/json-schema`, no eval). Lockfile with frozen installs in CI; `pnpm audit` of all dependencies and a license check on every pull request; Dependabot; packages published from CI with npm provenance; 2FA on the npm account.                                                                                      |

### Known limits

- **Time limits are cooperative.** JavaScript cannot interrupt synchronous code, so a rule stops at its time limit only if it checks it. Built-in rules call `checkTime()` every few thousand values, and async rules are cut off by a timer. A TypeScript rule you install that loops without calling `checkTime()` can still run past its limit. A single regular-expression match also runs to completion, which is why patterns are screened and inputs are capped. Running rules in isolated workers is on the roadmap.
- **Regular expressions are screened, not proven safe.** The screen rejects the known dangerous shapes. Input length limits bound the damage of anything it misses.
- **Memory grows with the input.** Large files need memory in proportion to their size (about 3 KiB per row of 10 columns). The record and size limits stop runaway input, but a 5,000,000-row file can still need more memory than a small machine has.
- **Personal-data detection is heuristic.** It can miss personal data in oddly named fields. Masking applies to what is reported, whatever detection found.
- **Pack digests are not signatures.** A digest shows that a pack is the one you pinned. It does not show who wrote it. Signatures are planned for when a pack registry exists.

The full review of these controls against the project plan's threat table, with the tests that cover each one, is in [docs/guide/security-review.md](docs/guide/security-review.md).
