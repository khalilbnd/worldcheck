# Example 2: customers and orders, privacy and integrity in one report

`customers.csv` and `orders.csv` contain deliberate problems:

- a stored card number
- an email address and a phone number inside free-text notes
- government identifiers with no recorded reason for holding them
- records past a three-year retention period
- an order for a customer who does not exist
- a wrong line total
- a delivery dated before its shipment
- a mistyped IBAN and barcode
- a customer entered twice under different ids

`worldcheck.config.json` supplies two facts: the declared personal data fields and the retention period. It deliberately leaves out the reason for holding government IDs, so that rule reports `unknown`, not `pass`.

## With the command line

```sh
cd examples/customers-orders
npx worldcheck check                                   # all domains
npx worldcheck check -d privacy                        # privacy only
npx worldcheck check -o report.html --audit-log audit.jsonl
npx worldcheck check -o report.json --audit-log audit.jsonl
npx worldcheck verify report.json --audit-log audit.jsonl
```

The run date is fixed in the config (`asOf`), so findings are the same on every run. No raw personal value appears in any report: the card number shows as `****1111`.

## From code

`check.mjs` builds the same report with the library:

```sh
node check.mjs          # readable report
node check.mjs --json   # full JSON report
```
