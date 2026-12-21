# @worldcheck/integrity

## 0.1.0-alpha.0

### Minor Changes

- Privacy and integrity: pure-TypeScript SHA-256 and HMAC, canonical hashes and dataset fingerprints in every report (`inputs`), checksum algorithms (Luhn, IBAN, GTIN, ISBN), `reference` and `checksum` check types, and an evidence model with category, confidence and related locations. New `@worldcheck/privacy` (personal data detection with confidence scores, classification, masking, keyed pseudonymization, 6 rules) and `@worldcheck/integrity` (6 rules). Field-name helpers moved from quality into core.

### Patch Changes

- Updated dependencies
  - @worldcheck/core@0.1.0-alpha.1
