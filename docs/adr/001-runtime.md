# ADR-001: Node.js LTS first, with a portable core

- Status: Accepted
- Date: 2026-12-21

## Context

WorldCheck runs in CI pipelines and developer machines today, and may run in browsers or other runtimes later. Browser support is cheap later only if the core never depends on Node.js-only APIs.

## Decision

- Target the supported Node.js LTS lines: 22 (maintenance), 24 (maintenance) and 26 (active). CI tests all three. `engines.node` is `>=22.12.0`.
- `@worldcheck/core` uses no Node.js built-ins (`fs`, `path`, `Buffer`, `process`, `crypto` and so on). The few host APIs it needs (`setTimeout`, `clearTimeout`, `AbortController`) are declared in `src/host.ts` and exist in Node.js, Deno, Bun and browsers. File access, hashing with Node crypto and similar belong in other packages.
- This is enforced three ways: the core is type-checked with no Node or DOM type definitions (`tsconfig.src.json`), ESLint forbids Node imports and globals in `packages/core/src`, and a test scans the sources.
- TypeScript 6.0 is used for now. TypeScript 7 (the native compiler) is out, but typescript-eslint supports only `<6.1`. Move to 7 when the lint toolchain supports it.
- Output is ESM with a CommonJS build, built by tsdown.

## Consequences

The core cannot read files or compute SHA-256 through Node APIs. Canonical hashing (phase 3) uses WebCrypto (`crypto.subtle`), which is async and available in all target runtimes.
