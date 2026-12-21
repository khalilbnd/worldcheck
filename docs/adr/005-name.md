# ADR-005: Project name

- Status: **Proposed, needs a decision before anything is published**
- Date: 2026-12-21

## Context

"WorldCheck" is a working title. A name clash found after publishing would force a rename of every package.

## Findings (2026-12-21)

| Name           | npm scope              | Unscoped npm package  | GitHub account                                                          |
| -------------- | ---------------------- | --------------------- | ----------------------------------------------------------------------- |
| WorldCheck     | `@worldcheck` free     | `worldcheck` free     | `worldcheck` free                                                       |
| DataGuard      | `@dataguard` **taken** | `dataguard` free      | `DataGuard` **taken** (user account, 2013, empty)                       |
| OpenCompliance | `@opencompliance` free | `opencompliance` free | `opencompliance` **taken** (organization, 2015, 2 dormant repositories) |

Trademark databases (USPTO, EUIPO) were not searched automatically and must be checked by hand. Known conflicts from general knowledge:

- **World-Check** is an established product of LSEG (formerly Refinitiv): a risk-screening database used for KYC and anti-money-laundering compliance. It is in the same field (compliance) as this project, so the conflict risk is high.
- **DataGuard** is the name of a privacy and compliance software company, also in the same field.

## Decision

Pending. Choose a name after a manual trademark search. Until then the packages use the `@worldcheck` scope only as a working title, and nothing is published.

## Consequences

Renaming before the first publication is a search-and-replace of the scope and the engine name constant (`packages/core/src/version.ts`).
