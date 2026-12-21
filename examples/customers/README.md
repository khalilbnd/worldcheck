# Example 1: check a customer file

`customers.csv` contains deliberate problems: a duplicate id, malformed emails and URLs, a birth date in the future, an ambiguous date, lower-case country and currency codes, an amount with a thousands separator, a placeholder value, trailing spaces and a short row. `rules.json` adds five project-specific declarative rules (required fields, allowed status values, a cross-field date check and more).

## With the command line

`worldcheck.config.json` names the file and the extra rules, so no arguments are needed:

```sh
cd examples/customers
npx worldcheck validate
npx worldcheck check
npx worldcheck check -o report.html
```

The exit code is 1 because rules fail, so the same command can gate a CI job.

## From code

`validate.mjs` does the same with the library: it streams the file, runs the quality rules from `@worldcheck/quality` and the rules in `rules.json`, and prints the report.

```sh
npm install @worldcheck/core @worldcheck/quality
node validate.mjs customers.csv
```
