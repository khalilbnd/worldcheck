---
description: What WorldCheck trusts, how it protects the data it reads and the machine it runs on, its limits, and how to report a vulnerability.
---

# Security

WorldCheck reads data that is often sensitive and often untrusted. It has no
server, no account, no telemetry and no network access. This page summarizes
the threat model; the full version is in
[SECURITY.md](https://github.com/khalilbnd/worldcheck/blob/main/SECURITY.md),
and the review of each control, with the tests that cover it, is in the
[Security review](./security-review.md).

## Reporting a vulnerability

Report vulnerabilities privately, through GitHub's private vulnerability
reporting on the repository's Security tab, not in a public issue. Expect an
acknowledgement within 7 days and an assessment within 14 days. Include steps
to reproduce, the affected versions and, if you can, a minimal input with
made-up values.

| Version    | Fixes                                  |
| ---------- | -------------------------------------- |
| 1.x        | Security fixes and bug fixes           |
| 1.0.0-rc.x | Security fixes until 1.0.0 is released |
| 0.x alpha  | None; upgrade to 1.x                   |

## What is trusted

| Input                                                        | Trust                              |
| ------------------------------------------------------------ | ---------------------------------- |
| CSV, TSV and JSON datasets                                   | Untrusted                          |
| Rule packs (`--pack`, `loadPack`) and rule files (`--rules`) | Untrusted                          |
| Facts files and evaluation context                           | Untrusted                          |
| Saved reports and audit logs read by `report` and `verify`   | Untrusted                          |
| `worldcheck.config.json` and command-line flags              | Trusted: chosen by whoever runs it |
| TypeScript rules and packages you install                    | Trusted: code you chose to run     |

## Controls

- **No code from data.** Rules and packs are data. There is no `eval`, `new Function` or dynamic `import()` in any package; expressions are parsed and interpreted.
- **Safe regular expressions.** Patterns with nested repetition, repeated alternation, back-references or look-arounds are refused. Patterns are at most 500 characters and run only on values up to 10,000 characters.
- **Input limits.** 256 MiB per JSON file, nesting depth 64, 5,000,000 records per dataset, 10,000 columns and 1 MiB per CSV field. CSV is read as a stream.
- **No prototype pollution.** JSON is parsed into null-prototype objects, and `__proto__`, `constructor` and `prototype` keys are refused in input, rule parameters, facts and CSV headers.
- **No raw values in output.** Reports carry field paths and masked values only, and there is no option to include raw values. Rule error messages are hidden unless `exposeErrorMessages` is set, and JSON parse errors give a position, never the surrounding text.
- **Safe HTML reports.** Every value is escaped, links are limited to `http(s)`, and a Content Security Policy blocks scripts and network loads.
- **No unearned `pass`.** Missing context gives `unknown`; a rule error or timeout gives `not_assessed`. Draft rules run only when asked for.
- **Pinned packs.** Each pack has a SHA-256 digest checked on load and recorded in reports. `packPins` refuses a pack whose version or digest differs.
- **Tamper-evident reports.** Audit records hash the report and chain to the previous record; `worldcheck verify` detects a changed report or a broken chain.
- **Few dependencies.** One third-party runtime dependency, `@cfworker/json-schema`. CI installs from a frozen lockfile and runs `pnpm audit` and a license check on every pull request.

## Known limits

::: warning Time limits are cooperative
JavaScript cannot interrupt synchronous code, so a rule stops at its time
limit only if it checks the clock. Built-in rules do. A TypeScript rule you
install that loops without calling `checkTime()` can run past its limit.
:::

- **Regular expressions are screened, not proven safe.** The length limits bound the damage of anything the screen misses.
- **Memory grows with the input**, at about 3 KiB per row of 10 columns. See [Performance and limits](./benchmarks.md).
- **Personal-data detection is heuristic.** It can miss personal data in oddly named fields. Masking applies to everything reported, whatever detection found.
- **Pack digests are not signatures.** A digest shows that a pack is the one you pinned, not who wrote it.
- **An audit record proves the report was not changed**, not that the data or events it describes are true. Someone who can rewrite the whole log can rebuild the chain, so keep the latest record hash somewhere else. See [Audit records](./audit.md).
