---
title: 'Rule: quality.ip.format (IP addresses are valid)'
labels: [good first rule, quality]
---

## The rule

**Id:** `quality.ip.format`
**Title:** IP addresses are valid

Fields that hold an IP address should contain a valid IPv4 or IPv6 address. The core already has `ipv4` and `ipv6` formats.

| Outcome          | When                                                           |
| ---------------- | -------------------------------------------------------------- |
| `fail`           | A value that is neither a valid IPv4 nor a valid IPv6 address. |
| `pass`           | Every value is valid.                                          |
| `not_applicable` | No matching fields.                                            |

**Fields it looks at:** `ip`, `ip_address`, `ipaddress`, `client_ip`, `remote_addr`.

## How to build it

Use `fieldRule` with `matchesFormat(value, 'ipv4') || matchesFormat(value, 'ipv6')` from `@worldcheck/core`. Note that IP addresses are personal data under GDPR, so evidence must stay masked.

1. Add the rule to `packages/quality/src/rules.ts`, with a title, description, severity, remediation and version `1.0.0`. Add its id to `QUALITY_RULE_IDS`.
2. Add cases to `packages/quality/test/fixtures/rule-cases.json`: at least one `pass`, one `fail` and one `not_applicable`, with made-up values.
3. List the rule in `docs/guide/data-quality.md`.
4. Run `pnpm check`, then `pnpm changeset` (a `minor` change to `@worldcheck/quality`).

## Done when

- [ ] The three outcomes above are tested.
- [ ] Evidence shows field paths and masked values only, never the raw value.
- [ ] The rule is in the docs, and `pnpm check` passes.

New to the project? Start with [CONTRIBUTING.md](../../CONTRIBUTING.md#writing-a-rule). Comment here to say you are working on it, and ask anything.
