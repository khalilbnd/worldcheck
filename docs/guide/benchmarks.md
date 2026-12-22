# Performance and limits

These numbers are for a full `check`: all 31 quality, privacy and integrity rules, on one customer file with 10 columns. The figures are from `benchmarks/results.json` in the repository.

| Rows      | Parse | Evaluate | Total  | Records per second | Peak memory |
| --------- | ----- | -------- | ------ | ------------------ | ----------- |
| 100,000   | 0.5 s | 3.3 s    | 3.8 s  | 26,451             | 508 MiB     |
| 1,000,000 | 4.5 s | 32.0 s   | 36.5 s | 27,410             | 3,100 MiB   |

**Hardware:** AMD Ryzen 5 5600G (6 cores, 12 threads), 15 GiB RAM, Windows 11, Node.js 24.17.0. WorldCheck 1.0.0-rc.1.

**Data:** generated with a fixed seed, with realistic defects: about 1% invalid emails, 0.5% duplicate ids, 2% missing phone numbers, some unknown country codes and dates in the future.

## Run them yourself

```sh
pnpm build
node scripts/bench.mjs                 # 100k and 1M rows
node scripts/bench.mjs --rows 250000   # any size
node scripts/bench.mjs --check         # fail if a budget is broken
```

Each size runs in its own Node.js process, so peak memory is measured for that size alone. The generated files go to your system's temp folder and are reused.

## Budgets

`benchmarks/budgets.json` sets the floor: at least 8,000 records per second, at most 1 GiB of memory for 100,000 rows and 4.5 GiB for 1,000,000 rows, and no rule may run out of time. CI runs the 100,000-row benchmark against its budget on every pull request.

## Large files

- **Memory.** WorldCheck holds the whole dataset in memory while it evaluates. CSV is read as a stream, but the rules need all records at once, for example to find duplicates. Expect about 3 KiB per row of 10 columns. Node.js limits its heap by default, based on your RAM (about 4 GiB on a 16 GB machine, less on smaller ones). For a million rows or more, raise it:

  ```sh
  NODE_OPTIONS=--max-old-space-size=8192 npx worldcheck check big.csv
  ```

- **Time limits.** Each rule has a time limit: one minute in the CLI, 10 seconds in the library by default. Built-in rules check it as they go. On 1,000,000 rows the slowest rule (exact duplicate detection) takes about 5.5 seconds on the machine above. For larger files or slower machines, raise it with `--timeout 120000` or `"ruleTimeoutMs": 120000`. A rule that runs out of time reports `not_assessed` with the reason `timeout`, never `pass`.
- **Hard limits.** Input files can be at most 256 MiB for JSON and 5,000,000 records per dataset. Single CSV fields can be at most 1 MiB, and rows at most 10,000 columns.

Evaluating rule by rule over a stream, so memory doesn't grow with the file, is on the [roadmap](https://github.com/khalilbnd/worldcheck/blob/main/ROADMAP.md).
