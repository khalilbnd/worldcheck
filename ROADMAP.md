# Roadmap

What comes after 1.0. Dates are targets, not promises. Ideas and comments are welcome in issues.

## 1.0: now

A deterministic, explainable rules engine for JSON and CSV data: data quality, privacy and integrity rules, rule packs for GDPR and Algeria Law 18-07 (draft, awaiting legal review) with skeletons for California and Brazil, a CLI, JSON and HTML reports, and audit records.

**Before 1.0.0 final:**

- A second-person review of the GDPR and Algeria packs, with statuses recorded.
- A second-person review of the security review and threat model.
- Feedback from the release candidate.

## 1.x: months 1 to 3

- **Lower memory for large files.** Evaluate over a stream instead of holding the whole dataset, so memory stops growing with the file. Today 1,000,000 rows need about 3 GiB.
- **Faster fingerprints.** Use the host's native SHA-256 where it exists. Fingerprinting is about a third of the run time on large files.
- **Rule isolation.** Run TypeScript rules in workers, so a rule that never checks its time limit can still be stopped.
- **More data quality rules**, starting with the `good first rule` issues.
- **API reference** generated from the TSDoc comments, on the documentation site.
- **GitHub Action** that runs a check and posts the report summary on the pull request.

## Months 4 to 6

- **Security and governance domains:** rules drawn from ISO/IEC 27001 and OWASP ASVS, for configuration and access data.
- **More jurisdictions:** the California and Brazil packs beyond skeletons, with reviewers from those jurisdictions.
- **More input formats:** NDJSON and Parquet.

## Later

- **A pack registry** with signed packs, so a pack's origin can be checked as well as its content.
- **Standards mappings,** so one rule can point to several sources.
- **Incremental runs** that re-check only what changed since the last report.

## Not planned

- **Legal conclusions.** WorldCheck will not say that an organization "complies" with a law. It reports technical and policy evaluations; people make legal judgements.
- **Telemetry, accounts or a hosted service** in the open-source project.
- **Running arbitrary code from rule packs.** Packs stay data.
