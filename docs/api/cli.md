---
description: Reference for @worldcheck/cli as a library - running the command from code, the configuration types and loaders, and exit codes.
---

# @worldcheck/cli

The `worldcheck` command. Every command and flag is documented in
[Command line](../guide/cli.md) and the config file in
[Configuration file](../guide/configuration.md). This page covers what the
package exports for use from code.

```ts
import { EXIT, loadConfig, main } from '@worldcheck/cli';
```

`@worldcheck/cli` is an ES module package and needs Node.js.

## `main()`

```ts
function main(argv: readonly string[], io: CliIo): Promise<number>;

interface CliIo {
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}
```

Runs one command exactly as the `worldcheck` binary would, with the
arguments that follow the command name, and resolves with the exit code. It
never throws: problems are written to `io.stderr` and reflected in the code.
Use it to run the CLI in tests or wrap it in another tool.

::: warning Experimental
`main()` can change in a minor release. The command line itself, its flags,
exit codes and config keys, is stable. See [API stability](../guide/api-stability.md).
:::

```ts
let out = '';
const code = await main(['check', 'customers.csv', '--format', 'json'], {
  cwd: process.cwd(),
  env: process.env,
  stdout: (text) => (out += text),
  stderr: (text) => process.stderr.write(text),
});
const report = JSON.parse(out);
```

## `EXIT`

```ts
const EXIT: { ok: 0; findings: 1; usage: 2; internal: 3 };
```

| Code | Name       | Meaning                                                             |
| ---- | ---------- | ------------------------------------------------------------------- |
| `0`  | `ok`       | The run finished and nothing reached the `--fail-on` level          |
| `1`  | `findings` | Findings reached the `--fail-on` level, or `verify` found a problem |
| `2`  | `usage`    | Usage, configuration or input error; nothing was evaluated          |
| `3`  | `internal` | Internal error                                                      |

## Configuration

```ts
function loadConfig(cwd: string, explicit?: string): { config: WorldCheckConfig; path?: string };
function parseConfig(value: JsonValue, baseDir: string, source?: string): WorldCheckConfig;
const CONFIG_FILE_NAME = 'worldcheck.config.json';
const STARTER_CONFIG: string; // what `worldcheck init` writes
```

`loadConfig` reads the file named by `explicit`, or `worldcheck.config.json` in
`cwd` when it exists; without either, `config` is empty and `path` is
undefined. `parseConfig` checks a parsed object and resolves its paths against
`baseDir`. Both throw `UsageError` listing every problem, including unknown
keys.

`WorldCheckConfig` has one optional property per config key:

```ts
interface WorldCheckConfig {
  datasets?: DatasetConfig[]; // { path, name?, format?, recordsPath?, delimiter?, inferTypes? }
  domains?: string[];
  jurisdictions?: string[];
  rules?: string[];
  packs?: string[];
  includeDraft?: boolean;
  packPins?: Record<string, { version?: string; digest?: string }>;
  facts?: JsonObject | string; // inline, or a path to a JSON file
  industry?: string;
  purpose?: string;
  asOf?: string;
  report?: { format?: 'text' | 'json' | 'html'; out?: string; title?: string };
  auditLog?: string;
  failOn?: 'fail' | 'review' | 'never';
  ruleTimeoutMs?: number;
  quality?: { missingValueThreshold?: number };
}
```

## `UsageError`

```ts
class UsageError extends Error {}
```

Problems the user can fix: bad flags, a bad config, unreadable files. The
command prints the message and exits with code `2`.

## `HELP`

The text `worldcheck --help` prints, with the CLI and engine versions.
