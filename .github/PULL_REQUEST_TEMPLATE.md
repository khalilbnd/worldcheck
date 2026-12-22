## What this changes

<!-- One or two sentences. Link the issue it closes, if any. -->

## Checklist

- [ ] Tests cover the change, and `pnpm check` passes.
- [ ] A changeset describes it (`pnpm changeset`), unless it changes only docs or tests.
- [ ] No real personal data in fixtures, tests or examples.
- [ ] Reports still show no raw values, and missing context still gives `unknown`, never `pass`.

**For rule or rule pack changes:**

- [ ] Every new or changed rule cites its source (document and article).
- [ ] The rule's version is bumped if its results change, and the pack's expected results are updated in this pull request.
- [ ] New regulatory rules are `draft`. Only a reviewer who did not write a rule moves it to `reviewed` (see GOVERNANCE.md).
