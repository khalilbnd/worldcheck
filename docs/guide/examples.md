# Examples

Three complete examples live in the
[`examples`](../../examples/) folder of the repository. Each has a
`worldcheck.config.json`, so inside its folder `npx worldcheck check` (or
`evaluate`) needs no arguments, and a script that does the same from code.

From a clone, run `pnpm install && pnpm build` once first.

## 1. Check a customer file

[`examples/customers`](../../examples/customers/README.md): one CSV file
with a duplicate id, malformed emails and URLs, a future birth date,
lower-case country codes and more, plus five project-specific declarative rules
in `rules.json`.

```sh
cd examples/customers
npx worldcheck check
```

Shows: the quality rules, your own declarative rules, masked evidence, exit
code 1 on failure.

## 2. Customers and orders: privacy and integrity

[`examples/customers-orders`](../../examples/customers-orders/README.md):
two related files with a stored card number, personal data in free text, an
order for a customer who does not exist, a wrong line total, a delivery before
its shipment, a bad IBAN and a customer entered twice.

```sh
cd examples/customers-orders
npx worldcheck check -o report.json --audit-log audit.jsonl
npx worldcheck verify report.json --audit-log audit.jsonl
```

Shows: personal data detection with confidence scores, cross-file integrity
checks, an "unknown" for a missing fact, audit records.

## 3. One dataset, two jurisdictions

[`examples/jurisdictions`](../../examples/jurisdictions/README.md): the same
data and the same facts evaluated for the EU and for Algeria.

```sh
cd examples/jurisdictions
npx worldcheck evaluate -j EU     # PASS
npx worldcheck evaluate -j DZ     # REVIEW REQUIRED: an ANPDP authorisation is not on record
```

Shows: rule packs, source citations, draft warnings, and how the same facts
lead to different results under different laws.
