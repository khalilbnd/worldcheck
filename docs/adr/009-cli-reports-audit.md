# ADR-009: Command line, HTML reports and audit records

- Status: Accepted
- Date: 2026-12-21

## Context

Phase 5 adds the tools most people will meet first: a command line, reports
they can share, and a way to show later that a report was not changed. Each
has a safety angle: the CLI reads untrusted files, the HTML report carries
data into a browser, and an audit trail invites claims it cannot support.

## Decisions

1. **One CLI package, no argument-parsing dependency.** `@worldcheck/cli`
   uses `node:util` `parseArgs` in strict mode. `main(argv, io)` returns an
   exit code instead of exiting, so it is tested in-process.
2. **Exit codes are a contract:** 0 ok, 1 findings reached `--fail-on`
   (default: a failed rule), 2 usage or input error, 3 internal error.
   "Unknown" results fail a CI job only with `--fail-on review`: we do not
   want a missing fact to look like a failure by default, nor like a pass.
3. **`check` never runs jurisdiction packs; `evaluate` runs only the packs
   that cover the requested jurisdiction,** and drafts only with
   `--include-draft`. A jurisdiction without a pack is a usage error, not an
   empty pass.
4. **The config file is strict.** Unknown keys are errors; paths are
   relative to the file. Flags override it.
5. **The HTML report is one file with no scripts** and a
   Content-Security-Policy of `default-src 'none'`. Every value is escaped;
   links are kept only for `http(s)` URLs. It is built by string templates
   in `@worldcheck/report`, with no template engine dependency.
6. **Audit records prove integrity, not truth.** A record holds the
   report's canonical hash, versions, pack digests, input fingerprints and the
   previous record's hash, and is hashed itself. Records are appended to a
   JSON Lines log. Every record carries a statement that it does not prove
   the input is true or that any law is complied with, and the docs say the
   same. Signing and external timestamping are left to the storage the user
   chooses.
7. **Reproducible timestamps** come from `SOURCE_DATE_EPOCH`, the
   convention reproducible builds use.

## Consequences

- No new runtime dependencies outside the workspace.
- A chain of audit records can be rewritten by anyone who can rewrite the
  whole log; the guide says to keep it on write-once storage when that
  matters.
- The docs site (VitePress, a development dependency only) is built in CI,
  which also checks its internal links.
