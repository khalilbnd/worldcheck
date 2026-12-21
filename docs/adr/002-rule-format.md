# ADR-002: Hybrid rule format

- Status: Accepted
- Date: 2026-12-21

## Context

Rules must be safe to accept from the community and expressive enough for complex checks. The rule schema is the public contract and is expensive to change.

## Decision

A rule is one of:

- a **declarative rule** (`check`): JSON or YAML data with a check `type` and parameters, executed by check handlers that ship with WorldCheck. Safe to load from untrusted sources. It has a JSON Schema (`packages/core/schemas/declarative-rule.schema.json`).
- a **code rule** (`evaluate`): a TypeScript function, loaded only from packages the user installs explicitly.

Both share the same metadata: id, version, domain, severity, lifecycle status, applicability, effective dates, references, remediation, required facts, prerequisites and timeout. There is no `eval`, `new Function` or other dynamic code execution anywhere; expressions in declarative rules (phase 2) use a small purpose-built language.

The contract types live in `packages/core/src/types.ts`; JSON Schemas are generated from them and a test fails if they are out of date.

## Consequences

Contract changes need a schema regeneration and a changeset. Before v1.0 the schema may still change; after v1.0 changes are additive, and breaking changes come with migration tooling.
