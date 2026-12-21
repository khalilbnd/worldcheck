# Changesets

Every pull request that changes a published package adds a changeset:

```sh
pnpm changeset
```

Releases are prepared with `pnpm version-packages` and are never published without the maintainer's explicit approval.
