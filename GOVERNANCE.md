# Governance

This document says who decides what in WorldCheck, and how rule corrections are handled. It is short on purpose and will grow with the project.

## Roles

**Core maintainer.** At launch there is one: [@khalilbnd](https://github.com/khalilbnd). The core maintainer owns the engine, the release process and this document, merges pull requests, and publishes releases.

**Domain maintainers.** A domain maintainer looks after one area: a domain package (`quality`, `privacy`, `integrity`) or a rule pack (`gdpr`, `dz-18-07` and so on). They review and merge pull requests in that area and approve rule status changes there.

How someone becomes a domain maintainer:

1. They have had **three pull requests accepted in that domain**, at least one of them a rule or a rule correction.
2. The core maintainer (or, later, the existing maintainers of that domain) **invites** them.
3. They accept, and are added to `CODEOWNERS` and to the list below.

A domain maintainer who is inactive for six months is asked whether they want to continue, and moved to emeritus if not.

**Reviewers.** Anyone can review a pull request. For rule packs, a reviewer who knows the law in question can review rules against their source, as described below.

### Current maintainers

| Area      | Maintainers |
| --------- | ----------- |
| Core      | @khalilbnd  |
| All packs | @khalilbnd  |

## Decisions

Most decisions happen in pull requests: a maintainer of the area approves and merges. Larger changes (a new package, a change to a stable API, a new jurisdiction pack, a change to this document) start as an issue, stay open for comment for at least a week, and are decided by the core maintainer. The reasoning for significant technical decisions is recorded as an ADR in `docs/adr/`.

## Rule packs

Regulatory rules carry the most risk, so they follow a stricter path.

### Lifecycle

Every rule has a status: `draft`, `reviewed`, `approved` or `deprecated`. The engine runs `draft` rules only on request and labels their results.

1. **Draft.** A contributor opens a pull request with the rule, a citation to the official source, and tests. CI checks the manifest, the hashes, the citation and the tests.
2. **Reviewed.** A reviewer **who did not write the rule** checks its interpretation against the source, and records the review in the pack's `reviews` (who, when, what they checked). A reviewer should know the law in question, for example as a lawyer or data protection officer in that jurisdiction.
3. **Approved.** A domain maintainer for the pack approves the reviewed rule. The pack version is bumped and released.
4. **Deprecated.** When the law or its reading changes, the affected rules are deprecated with a pointer to their replacements. Old results stay reproducible by pinning the earlier pack version.

A pack's status can be no further along than the review it records. No rule moves past `draft` on the word of its author alone, whoever the author is.

### Reporting a rule correction

Anyone who thinks a rule gives a wrong result, cites the wrong article or misreads its source can open a [rule correction](https://github.com/khalilbnd/worldcheck/issues/new?template=rule_correction.yml). Please include the official source.

How a correction is handled:

1. **Within 7 days** a maintainer acknowledges it and labels it `rule-correction`.
2. **Triage.** The maintainer decides whether it is a wrong outcome, a wrong citation, a misreading or a change in the law, and how serious it is. A rule that could give `pass` where it should give `fail` is treated as urgent.
3. **Urgent corrections** are fixed in a patch release. If a fix will take time, the rule is deprecated first so it stops running by default.
4. **The fix** goes through the normal lifecycle: a corrected rule returns to `draft` unless the review covers the change.
5. **The changelog** lists every correction, the rule versions affected, and what a user who relied on the old result should check.

### What a review is not

A review records that someone checked a rule's reading of its source. It is not legal advice, and it does not make WorldCheck's results a statement of compliance. Every pack README and every report says so.

## Code of conduct

Everyone in the project follows the [Code of Conduct](CODE_OF_CONDUCT.md). The core maintainer handles reports.

## Changing this document

Changes to this document follow the "larger changes" process above.
