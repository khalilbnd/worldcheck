# @worldcheck/cli

The `worldcheck` command: checks data files against quality, privacy, integrity and jurisdiction rules and writes explainable reports. Runs locally; makes no network requests.

```sh
npm install --save-dev @worldcheck/cli
npx worldcheck check customers.csv                  # quality, privacy and integrity
npx worldcheck check customers.csv -o report.html   # self-contained HTML report
npx worldcheck evaluate -j EU customers.csv --facts facts.json --include-draft
```

Commands: `init`, `validate`, `check`, `evaluate`, `report`, `verify`, `rules`. Exit codes: 0 ok, 1 findings reached `--fail-on`, 2 usage or input error, 3 internal error. See the [command line guide](../../docs/guide/cli.md) and [get started](../../docs/guide/getting-started.md).

Results are technical and policy evaluations, not legal advice or certification. The jurisdiction packs are drafts until a qualified person reviews them.
