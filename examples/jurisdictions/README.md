# One dataset, two jurisdictions

This example evaluates the [customers and orders](../customers-orders/README.md) data with the same facts (`facts.json`) under two jurisdictions:

- **EU**, where the draft GDPR pack applies. The transfer facts (standard contractual clauses) meet the transfer rule.
- **DZ**, where the draft Algeria Law 18-07 pack applies. The same transfer still needs an authorisation from the national authority (ANPDP), which the facts don't include, so that rule is `unknown`.

From the repository root, after `pnpm install && pnpm build`:

```sh
node examples/jurisdictions/evaluate.mjs EU
node examples/jurisdictions/evaluate.mjs DZ
```

Each finding cites the article it is based on, with a link to the official text. Both packs are drafts that no qualified lawyer has reviewed yet, and the report says so.
