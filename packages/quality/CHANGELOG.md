# @worldcheck/quality

## 0.1.0-alpha.2

### Patch Changes

- `quality.ids.unique` also checks a field named after its dataset, such as `customer_id` in `customers`. A field named after another dataset (`customer_id` in `orders`) is a reference and may still repeat.

## 0.1.0-alpha.1

### Patch Changes

- Privacy and integrity: pure-TypeScript SHA-256 and HMAC, canonical hashes and dataset fingerprints in every report (`inputs`), checksum algorithms (Luhn, IBAN, GTIN, ISBN), `reference` and `checksum` check types, and an evidence model with category, confidence and related locations. New `@worldcheck/privacy` (personal data detection with confidence scores, classification, masking, keyed pseudonymization, 6 rules) and `@worldcheck/integrity` (6 rules). Field-name helpers moved from quality into core.
- Updated dependencies
  - @worldcheck/core@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- Data quality: JSON and streaming CSV input, stable field paths, declarative checks (required, type, format, range, enum, unique, expression, record-count), a safe expression language, regex safety screening, value masking and a readable text report. New `@worldcheck/quality` package with 19 heuristic rules and a `json-schema` check type.

### Patch Changes

- Updated dependencies
  - @worldcheck/core@0.1.0-alpha.0
