# Customers and orders: quality, privacy and integrity in one report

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

`context.json` supplies two facts: the declared personal data fields and the retention period. It deliberately leaves out the reason for holding government IDs, so that rule reports `unknown`, not `pass`.

From the repository root, after `pnpm install && pnpm build`:

```sh
node examples/customers-orders/check.mjs          # readable report
node examples/customers-orders/check.mjs --json   # full JSON report
```

The run date is fixed in `check.mjs`, so the output is the same on every run. No raw personal value appears in either report.
