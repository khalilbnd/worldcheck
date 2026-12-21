# Example 3: one dataset, two jurisdictions

This example evaluates the [customers and orders](../customers-orders/README.md) data with the same facts (`facts.json`) under two jurisdictions:

- **EU**, where the draft GDPR pack applies. The transfer facts (standard contractual clauses) meet the transfer rule.
- **DZ**, where the draft Algeria Law 18-07 pack applies. The same transfer still needs an authorisation from the national authority (ANPDP), which the facts don't include, so that rule is `unknown`.

## With the command line

```sh
cd examples/jurisdictions
npx worldcheck evaluate -j EU          # PASS, exit 0
npx worldcheck evaluate -j DZ          # REVIEW REQUIRED, exit 1 (failOn: review)
npx worldcheck rules -j DZ             # every rule, with the Algeria pack
```

The config sets `includeDraft: true`: both packs are drafts that no qualified lawyer has reviewed yet, and every report says so. Each finding cites the article it rests on, with a link to the official text.

## From code

```sh
node evaluate.mjs EU
node evaluate.mjs DZ
```
