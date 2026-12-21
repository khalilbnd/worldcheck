# @worldcheck/core

## 0.1.0-alpha.2

### Minor Changes

- Rule packs: `fact` check type with `when` conditions, `personal-data` check type in privacy, and the new `@worldcheck/packs` package with the pack specification 1.0, a validating loader (hash check, version and digest pins, lifecycle and reference rules), a pack test runner, a Node directory loader, and draft packs for the GDPR and Algeria Law 18-07 plus California CCPA and Brazil LGPD skeletons. Text reports warn when results come from draft rules.

## 0.1.0-alpha.1

### Minor Changes

- Privacy and integrity: pure-TypeScript SHA-256 and HMAC, canonical hashes and dataset fingerprints in every report (`inputs`), checksum algorithms (Luhn, IBAN, GTIN, ISBN), `reference` and `checksum` check types, and an evidence model with category, confidence and related locations. New `@worldcheck/privacy` (personal data detection with confidence scores, classification, masking, keyed pseudonymization, 6 rules) and `@worldcheck/integrity` (6 rules). Field-name helpers moved from quality into core.

## 0.1.0-alpha.0

### Minor Changes

- Data quality: JSON and streaming CSV input, stable field paths, declarative checks (required, type, format, range, enum, unique, expression, record-count), a safe expression language, regex safety screening, value masking and a readable text report. New `@worldcheck/quality` package with 19 heuristic rules and a `json-schema` check type.
