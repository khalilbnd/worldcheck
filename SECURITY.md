# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's private vulnerability reporting ("Report a vulnerability" on the repository's Security tab). Do not open a public issue.

You can expect an acknowledgement within 7 days. Please include steps to reproduce and the affected versions.

## Supported versions

WorldCheck is pre-release. Until 1.0.0, only the latest version receives fixes.

## Security model (summary)

WorldCheck processes untrusted data and, later, untrusted rule packs. Controls built in from phase 1:

- Declarative rules are data. There is no `eval`, `new Function` or dynamic code execution anywhere. TypeScript rules load only from packages the user installs.
- Rule definitions and evaluation contexts are validated; `__proto__`, `constructor` and `prototype` keys are rejected, and parameters are limited in size and depth.
- Every rule has a time limit and runs isolated from the others: one rule's error does not affect the rest.
- Reports contain field paths and masked values, not raw values; rule error messages are hidden by default.
- No telemetry and no network calls.

A full threat model (assets, entry points, attacker goals) will be written before the 1.0 release.
