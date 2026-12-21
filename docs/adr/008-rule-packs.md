# ADR-008: Rule packs are sealed data, draft until a person reviews them

- Status: Accepted
- Date: 2026-12-21

## Context

Jurisdiction rules come from contributors and must be safe to load, traceable to their legal source, and honest about how far they have been checked. A wrong legal rule presented as authoritative is worse than no rule.

## Decision

- **Data only.** Pack rules are declarative. They can use only the check types the host engine registers, so a pack cannot run code.
- **Facts for obligations.** Obligations that can't be read from data become conditions on facts the user supplies. A missing fact gives `unknown`. One fact vocabulary is shared by all packs, so one context can be evaluated for any jurisdiction.
- **Traceable.** Every rule needs at least one reference to a source declared in the manifest, with a citation. The loader refuses rules without one.
- **Lifecycle enforced.** A pack's status needs a matching recorded review. No rule may be further along than its pack. Draft rules are excluded unless explicitly included, and text reports warn when results come from draft rules. All packs shipped so far are drafts.
- **Sealed.** Manifests carry canonical-JSON SHA-256 hashes of their files. The loader refuses changed files, and refuses versions or digests that don't match a pin.

## Consequences

- Packs can't express checks that need new logic until a check type is added in code and reviewed.
- Users must supply facts. Without them, most regulatory rules stay `unknown`. That is the intended, honest result.
- Article numbers in draft packs, especially the Algeria pack, must be verified against the official texts before review.
