# ADR-007: Built-in SHA-256 for fingerprints and pseudonyms

- Status: Accepted
- Date: 2026-12-21

## Context

Phase 3 needs hashing for dataset fingerprints, canonical hashes and keyed pseudonyms. The core avoids host APIs (ADR-001). Node's `crypto` is Node-only. Web Crypto's `subtle.digest` exists in Node, browsers and edge runtimes, but it is asynchronous and cannot hash incrementally, so a large dataset would have to be serialized whole before hashing.

## Decision

`@worldcheck/core` contains a small synchronous SHA-256 (FIPS 180-4) and HMAC-SHA-256 (RFC 2104) in plain TypeScript, with an incremental API.

- Tests compare it with `node:crypto` on known vectors and on random inputs split at random points.
- It is used for fingerprints, canonical hashes and pseudonymous tokens. It is not used for passwords, signatures or secrets at rest.
- Fingerprints hash each record's canonical JSON followed by a line feed, so they can be recomputed by anyone with the data and documented rules.

The privacy package offers only keyed pseudonyms (HMAC), never plain hashes of personal values. Plain hashes of emails or phone numbers can be reversed by guessing.

## Consequences

- It is slower than native SHA-256, which matters only for very large datasets. Phase 6 benchmarks it, and `fingerprintInputs: false` turns it off.
- The implementation must stay correct. The property test against `node:crypto` runs in CI.
