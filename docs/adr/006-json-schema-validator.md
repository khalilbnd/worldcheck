# ADR-006: JSON Schema validator without code generation

- Status: Accepted
- Date: 2026-12-21

## Context

The implementation plan names Ajv for JSON Schema validation. Ajv compiles each schema to JavaScript with `new Function`. The project rules forbid eval and dynamic code execution, and rule packs (which may carry schemas) are untrusted input. Building schemas into code at build time does not help, because the schemas arrive at run time.

## Decision

`@worldcheck/quality` uses [`@cfworker/json-schema`](https://github.com/cfworker/cfworker/tree/main/packages/json-schema), an MIT-licensed interpreting validator. Version 4.1.9 was checked for `eval`, `new Function`, dynamic `import()` and `fetch`; it uses none of them. It supports drafts 4, 7, 2019-09 and 2020-12.

Before a schema reaches the validator, WorldCheck:

- screens every `pattern` and `patternProperties` key with the same regex safety check as declarative rules, because the validator compiles them with `new RegExp`;
- rejects `$ref`, `$dynamicRef` and `$recursiveRef` that point outside the schema, so no reference can be fetched;
- hands the validator its own copy of the schema, because the validator annotates the object and rule parameters are frozen.

`@worldcheck/core` keeps no runtime dependencies. Ajv stays a development dependency, used only to test the generated contract schemas.

## Consequences

- Validation is slower than with compiled Ajv validators. That is acceptable for an evaluation tool, and Phase 6 measures it.
- Custom keywords and formats beyond the validator's own are not available inside `json-schema` checks. The `format` check covers WorldCheck's formats.
- If the validator is ever replaced, the screen and the evidence format stay the same.
