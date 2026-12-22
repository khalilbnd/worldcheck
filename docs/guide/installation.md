---
description: Requirements, installing the command line tool or the libraries from npm, module formats, browsers, and installing from source.
---

# Installation

Install the command line tool to check files from a terminal or a CI job, or
install the libraries to run checks from your own code. Both need Node.js 22.12
or later.

## Requirements

| Requirement | Version                                                         |
| ----------- | --------------------------------------------------------------- |
| Node.js     | 22.12 or later (CI tests Node.js 22, 24 and 26)                 |
| TypeScript  | Optional. Type declarations are included in every package.      |
| Network     | Only to install. WorldCheck makes no network requests when run. |

## Command line tool

```sh
npm install --save-dev @worldcheck/cli@next
npx worldcheck --version
```

`@worldcheck/cli` brings in every other WorldCheck package it needs, so this
one package is enough to run `check`, `evaluate`, `report` and `verify`. The
packages are release candidates, published under the `next` tag.

With other package managers:

```sh
pnpm add --save-dev @worldcheck/cli@next
yarn add --dev @worldcheck/cli@next
```

## Libraries

Install the engine and the rule packages you want to run:

```sh
npm install @worldcheck/core@next @worldcheck/quality@next @worldcheck/privacy@next @worldcheck/integrity@next
```

Add `@worldcheck/packs` for the jurisdiction rule packs and
`@worldcheck/report` for HTML reports and audit records. The
[library guide](./library.md) shows a complete run.

### Module formats

The library packages ship ES modules and CommonJS, each with type
declarations:

```ts
import { Engine } from '@worldcheck/core'; // ES modules
```

```js
const { Engine } = require('@worldcheck/core'); // CommonJS
```

`@worldcheck/cli` is an ES module package. Its programmatic entry point is
described in the [CLI API](../api/cli.md).

| Entry point                  | What it is                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| `@worldcheck/core`           | The stable API                                                                                     |
| `@worldcheck/core/extend`    | Experimental building blocks for writing check types; see [API stability](./api-stability.md)      |
| `@worldcheck/core/schemas/*` | JSON Schemas of declarative rules, contexts, findings and reports                                  |
| `@worldcheck/packs/node`     | Everything in `@worldcheck/packs`, plus `loadPackDirectory` for reading a pack folder with Node.js |

### Dependencies

`@worldcheck/core` has no runtime dependencies. The only third-party runtime
dependency of any package is the interpreting JSON Schema validator
`@cfworker/json-schema`, used by `@worldcheck/quality`
([ADR-006](../adr/006-json-schema-validator.md) explains why).

### Browsers

`core`, `quality`, `privacy`, `integrity`, `packs` (without `packs/node`) and
`report` use no Node.js APIs, and CI bundles them for the browser and runs the
bundle. Read CSV from a web `ReadableStream` with
[`csvDataset`](../api/core.md#csvdataset); everything else works the same.

## From source

To try changes that are not released yet, build the packages from a clone and
install them into another folder. You need [pnpm](https://pnpm.io/); the
version is pinned in `package.json`, and `corepack enable` installs it.

```sh
git clone https://github.com/khalilbnd/worldcheck.git
cd worldcheck
pnpm install
pnpm build
node scripts/install-local.mjs ../my-project
```

`install-local.mjs` packs the packages you just built and installs them into
the folder you name, exactly as `npm install` would.

## Check the installation

```sh
npx worldcheck --help
npx worldcheck rules
```

`rules` lists every rule `check` would run, with its domain, lifecycle status
and title. If either command fails, see
[Troubleshooting](./troubleshooting.md).
