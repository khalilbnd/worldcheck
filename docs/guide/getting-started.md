# Get started

This page takes you from nothing to a first report in about ten minutes. You
need [Node.js](https://nodejs.org/) 22.12 or later and a terminal. Nothing is
sent anywhere: WorldCheck reads your files and writes its report locally.

## 1. Install

Make a folder for this walkthrough and install the command line tool in it:

```sh
mkdir worldcheck-demo
cd worldcheck-demo
npm init -y
npm install --save-dev @worldcheck/cli
npx worldcheck --version
```

::: tip Before the first npm release
WorldCheck is not on npm yet. Until it is, install it from a copy of the source
instead of the `npm install` line above. You need [pnpm](https://pnpm.io/) for this:

```sh
git clone https://github.com/khalilbnd/worldcheck.git
cd worldcheck
pnpm install
pnpm build
node scripts/install-local.mjs ../worldcheck-demo
cd ../worldcheck-demo
```

`install-local.mjs` packs the packages you just built and installs them into
the folder you name, exactly as `npm install` would. Then carry on with
`npx worldcheck --version`.
:::

## 2. Add some data

Save this as `customers.csv` in the folder. It has a few problems on purpose:

```csv [customers.csv]
customer_id,full_name,email,country,signup_date,card_number,notes
C001,Ana Silva,ana.silva@example.com,PT,2024-03-02,,
C002,Karim Benali,karim.benali@example,DZ,2024-13-01,,call +213 555 12 34 56
C003,Ana Silva,ana.silva@example.com,PT,2024-03-02,4111111111111111,
C002,Lea Martin,,FR,2025-01-15,,
```

## 3. Check that WorldCheck can read it

```sh
npx worldcheck validate customers.csv
```

```text
Configuration, rules and input files are valid.
  customers: 4 record(s), 7 column(s)
  31 rule(s) available
```

`validate` reads your files and rules without evaluating anything. Use it
first whenever a file is new.

## 4. Run the checks

```sh
npx worldcheck check customers.csv
```

This runs the built-in data quality, privacy and integrity rules and prints a
report. It starts like this:

```text
WorldCheck report: FAIL
...
31 rules: 12 passed, 6 failed, 3 unknown, 0 not assessed, 10 not applicable

FAILED (6)
  [high] privacy.payment-cards.unmasked  No full payment card numbers are stored
      1 full payment card number was found.
      · customers › record 2 › card_number — value ****1111 — full card number
  [high] quality.ids.unique  Identifiers are unique
      · customers › record 3 › customer_id — value **** — same value as record 1
  ...
UNKNOWN (could not be decided) (3)
  [medium] privacy.retention.period  Personal data is not kept longer than the retention period
      Required fact was not supplied: privacy.retentionDays
```

Three things to notice:

- **Values are masked.** The card number shows as `****1111`; the report never
  prints raw personal data.
- **"Unknown" is not a pass.** The retention rule needs a fact that only you
  know (how long you keep the data). Until you supply it, the rule says
  "unknown" and names the missing fact.
- **The exit code is 1** because a rule failed, so a CI job would stop here.
  See [exit codes](./cli.md#exit-codes).

[Reading a report](./reports.md) explains every part of the output.

## 5. Save an HTML report

```sh
npx worldcheck check customers.csv -o report.html
```

Open `report.html` in a browser. It is one self-contained file with no
scripts and no external requests, so you can attach it to a ticket or an
email. Use `-o report.json` for the machine-readable version.

## 6. Supply facts and evaluate for a jurisdiction

Some rules depend on facts about your organization rather than on the data.
Save this as `facts.json`:

```json [facts.json]
{
  "privacy": {
    "lawfulBasis": "contract",
    "retentionDays": 730,
    "declaredFields": ["full_name", "email", "country", "card_number", "notes"]
  },
  "security": { "encryptionAtRest": true }
}
```

Then evaluate the data for the EU:

```sh
npx worldcheck evaluate -j EU customers.csv --facts facts.json --include-draft
```

The jurisdiction rules come in rule packs that cite their sources, for
example `gdpr Art. 6(1)`. All packs are still **drafts** that no lawyer has
reviewed, so they run only with `--include-draft`, and the report warns that
their results are a starting point for review. Try `-j DZ` for Algeria's Law
18-07 and compare.

## 7. Keep the settings in a file

Instead of repeating options, write them down once:

```sh
npx worldcheck init
```

This creates `worldcheck.config.json`. Point its `datasets` at your files and
run `npx worldcheck check` with no arguments. See
[Configuration file](./configuration.md).

## Next steps

- [Command line](./cli.md): every command and option.
- [Examples](./examples.md): three complete examples to copy.
- [Data quality](./data-quality.md): write your own rules.
- [Rule packs](./rule-packs.md): how jurisdiction rules are built and reviewed.
