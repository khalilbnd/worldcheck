# ADR-004: Apache License 2.0

- Status: Accepted
- Date: 2026-12-21

## Context

WorldCheck is infrastructure that companies will embed. Contributors and users need clear terms, including on patents. Changing a license after contributors join is very costly.

## Decision

All packages and rule packs are licensed under the Apache License 2.0, which includes an explicit patent grant. Contributions are accepted under the same license (inbound = outbound), per section 5 of the license.

## Consequences

Dependencies must have licenses compatible with Apache 2.0; a license check runs in CI from phase 6.
