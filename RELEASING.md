# Releasing

Releases are published from GitHub Actions, never from a laptop, so every package carries npm provenance. Only the core maintainer starts a release.

## One-time setup

1. **npm account:** turn on 2FA for publishing. Reserve the `@worldcheck` scope (create the organization on npmjs.com).
2. **Token or trusted publishing:** either add an automation token as the repository secret `NPM_TOKEN`, or configure npm trusted publishing for this repository and workflow (then the token is not needed).
3. **Environment:** in the repository settings, create an environment named `npm-publish` and add yourself as a required reviewer, so every publish needs one more click.
4. **Private vulnerability reporting:** Settings → Code security → turn it on.

## Each release

1. **Versions.** Changesets keeps versions and changelogs. For a release candidate the repository is in pre-release mode (`.changeset/pre.json`, tag `rc`):

   ```sh
   pnpm changeset            # describe changes, if not done in the pull requests
   pnpm version-packages     # bumps versions, writes the changelogs
   ```

   To leave pre-release mode for 1.0.0: `pnpm changeset pre exit`, then `pnpm version-packages` again.

2. **Checks.** On a clean checkout of `main`:

   ```sh
   pnpm install --frozen-lockfile
   pnpm check
   node scripts/phase6-gate.mjs
   ```

3. **Release notes.** Update the root `CHANGELOG.md` and the draft in `docs/launch/`.
4. **Dry run.** Actions → Release → Run workflow, with `dry-run` checked. It runs every gate and `pnpm publish --dry-run`. Read the list of files it would publish.
5. **Publish.** Run the workflow again with `dry-run` unchecked. Use the `next` dist-tag for release candidates and `latest` for final releases.
6. **Tag and release.** After the packages are on npm:

   ```sh
   git tag v1.0.0-rc.1
   git push origin v1.0.0-rc.1
   gh release create v1.0.0-rc.1 --prerelease --notes-file docs/launch/release-notes-1.0.0-rc.1.md
   ```

7. **Verify.** In an empty folder: `npm install @worldcheck/cli@next`, then follow the getting-started page. Check that `npm view @worldcheck/core@next` shows provenance.

## If something goes wrong

- A broken release: publish a fixed patch version. Use `npm deprecate` on the broken version with a message pointing to the fix. Do not unpublish.
- A leaked token: revoke it on npmjs.com at once, then check the packages' recent versions.
