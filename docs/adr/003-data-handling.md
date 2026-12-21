# ADR-003: Local-first data handling, no telemetry

- Status: Accepted
- Date: 2026-12-21

## Context

WorldCheck processes personal and sensitive data. Users must be able to run it without sending data anywhere.

## Decision

- No telemetry, analytics or network calls in any package. The core is checked for network APIs by lint and tests.
- Remote integrations (databases, APIs, registries) will be separate, optional packages that users install deliberately.
- Reports never contain raw sensitive values by default: only dataset names, record indexes, field paths and masked values. Fact values supplied in the context are not copied into reports, and rule error messages are hidden unless enabled.

## Consequences

Adapters that need the network live outside the core and are opt-in. Debugging a rule may require turning on `exposeErrorMessages` locally.
