# Example: validate a customer CSV file

`customers.csv` contains deliberate problems: a duplicate id, malformed emails and URLs, a birth date in the future, an ambiguous date, lower-case country and currency codes, an amount with a thousands separator, a placeholder value, trailing spaces and a short row.

```sh
npm install @worldcheck/core @worldcheck/quality
node validate.mjs customers.csv
```

`validate.mjs` streams the file, runs the generic quality rules from `@worldcheck/quality` and the declarative rules in `rules.json`, and prints a report. It exits with code 1 when any rule fails, so it can gate a CI job.
