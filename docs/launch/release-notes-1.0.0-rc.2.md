# WorldCheck 1.0.0-rc.2

Second release candidate for 1.0.0. **Documentation only: no code changes** since 1.0.0-rc.1.

## What changed

- Every package now has a complete, self-contained README, shown on its npm page: install, a runnable quick start, its rules or features, options and its full public API. The old READMEs linked to repository paths that don't resolve on npm.
- The library guide's declarative rule example put check parameters under `params`. The engine rejects that form (the rule reports `not_assessed`); the example now puts them directly on `check`.

## Install

```sh
npm install --save-dev @worldcheck/cli@next
```

Everything else about 1.0.0-rc.1 applies unchanged; see its [release notes](release-notes-1.0.0-rc.1.md).

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.
