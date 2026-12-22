# Rule packs

A rule pack is a versioned set of declarative rules for one legal or policy text, with the sources the rules cite and tests that pin down how they behave. WorldCheck ships four packs, all in **draft**:

| Pack                                                            | Text                                          | Coverage | Rules |
| --------------------------------------------------------------- | --------------------------------------------- | -------- | ----- |
| [`gdpr`](../../packages/packs/packs/gdpr/README.md)             | EU General Data Protection Regulation         | partial  | 11    |
| [`dz-18-07`](../../packages/packs/packs/dz-18-07/README.md)     | Algeria Law 18-07 on personal data protection | partial  | 8     |
| [`us-ca-ccpa`](../../packages/packs/packs/us-ca-ccpa/README.md) | California Consumer Privacy Act               | skeleton | 3     |
| [`br-lgpd`](../../packages/packs/packs/br-lgpd/README.md)       | Brazil LGPD                                   | skeleton | 4     |

::: warning Draft packs are not legal analysis
No qualified lawyer has reviewed them yet, so they report what the data and the facts you supply show for selected provisions. Draft rules do not run unless you pass `includeDraft: true`, and every result they give is labelled draft. A pass from any pack, draft or approved, does not mean you comply with the law.
:::

## Using packs

```ts
import { Engine, formatReport } from '@worldcheck/core';
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';
import { registerPrivacy } from '@worldcheck/privacy';

const gdpr = loadBuiltinPack('gdpr', { version: '0.1.0' }); // validated and hash-checked
const engine = registerPack(registerPrivacy(new Engine()), gdpr); // packs need the personal-data check

const report = await engine.evaluate(
  { datasets: [customers] },
  withPackPins({ jurisdictions: ['EU'], facts }, [gdpr]),
  { includeDraft: true },
);
console.log(formatReport(report));
```

- Each rule applies to the pack's jurisdictions. Under an `EU` context the Algeria rules are `not_applicable`. With no jurisdictions in the context, a rule's applicability is `unknown`.
- `withPackPins` records the pack versions in `report.rulesets`.
- To load your own pack from disk, use `loadPackDirectory(dir)` from `@worldcheck/packs/node`.

A runnable comparison of the EU and Algeria is in [examples/jurisdictions](../../examples/jurisdictions/README.md).

## Facts

Most legal obligations can't be read from data. Packs state them as conditions on **facts** you supply in the context. One vocabulary is shared across packs, so the same facts can be evaluated for any jurisdiction:

| Fact                                                                                                 | Type    | Meaning                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `privacy.lawfulBasis`                                                                                | text    | Basis for processing: `consent`, `contract`, `legal-obligation`, `vital-interests`, `public-task`, `legitimate-interests`    |
| `privacy.consent.recorded`                                                                           | boolean | Consent records are kept                                                                                                     |
| `privacy.specialCategoryBasis`                                                                       | text    | Basis recorded for special-category data                                                                                     |
| `privacy.retentionDays`                                                                              | number  | Retention period in days                                                                                                     |
| `privacy.recordsOfProcessing`                                                                        | boolean | A record of processing activities is maintained                                                                              |
| `privacy.declaredFields`                                                                             | list    | Declared personal data fields, as `dataset.path`                                                                             |
| `privacy.noticeProvided`                                                                             | boolean | A privacy notice is given at collection                                                                                      |
| `privacy.breachNotificationHours`                                                                    | number  | Deadline in the breach procedure for notifying the authority                                                                 |
| `privacy.dpo.required`, `privacy.dpo.designated`                                                     | boolean | Data protection officer needed / designated                                                                                  |
| `privacy.dpia.completed`                                                                             | boolean | An impact assessment was completed                                                                                           |
| `processing.largeScale`                                                                              | boolean | The processing is large-scale                                                                                                |
| `transfers.outsideJurisdiction`                                                                      | boolean | Data leaves the jurisdiction                                                                                                 |
| `transfers.mechanism`                                                                                | text    | `adequacy-decision`, `standard-contractual-clauses`, `binding-corporate-rules`, `other-appropriate-safeguards`, `derogation` |
| `security.encryptionAtRest`                                                                          | boolean | Stored personal data is encrypted                                                                                            |
| `marketing.directMarketing`, `marketing.priorConsent`                                                | boolean | Direct marketing is sent / with prior consent                                                                                |
| `dz.anpdp.formalityReference`                                                                        | text    | Reference of the declaration or authorisation filed with Algeria's ANPDP                                                     |
| `dz.anpdp.sensitiveDataAuthorisation`, `dz.anpdp.transferAuthorisation`                              | text    | ANPDP authorisation references                                                                                               |
| `us-ca.sellsOrShares`, `us-ca.optOutLink`, `us-ca.sensitiveUseBeyondPermitted`, `us-ca.limitUseLink` | boolean | California opt-out and limit-use facts                                                                                       |

A missing fact gives `unknown`, naming the fact. It never gives `pass`. Facts are your statements; WorldCheck cannot verify them. Facts are never echoed into reports, only their names and the condition checked.

## Specification (version 1.0)

A pack is a directory:

```
pack.json    manifest
rules.json   declarative rules (data only, no code)
tests.json   test cases
README.md    generated from pack.json and rules.json
```

### Manifest (`pack.json`)

| Field                  | Required              | Meaning                                                                                    |
| ---------------------- | --------------------- | ------------------------------------------------------------------------------------------ |
| `specVersion`          | yes                   | `"1.0"`                                                                                    |
| `id`                   | yes                   | Lower-case id; every rule id starts with `<id>.`                                           |
| `version`              | yes                   | Semantic version of the pack                                                               |
| `title`, `description` | title                 | What the pack covers                                                                       |
| `status`               | yes                   | `draft`, `reviewed`, `approved` or `deprecated`                                            |
| `coverage`             | yes                   | `complete`, `partial` or `skeleton`                                                        |
| `jurisdictions`        | yes                   | Codes the rules apply to (default for each rule)                                           |
| `sources`              | yes                   | Texts cited: `id`, `title`, `citation`, `url` (https), optional `language` and `consulted` |
| `requires`             | no                    | `engine` version range (`>=1.0.0 <2.0.0`) and `checkTypes` used                            |
| `reviews`              | for reviewed/approved | `reviewer`, `role`, `date`, `status` (`reviewed` or `approved`), `notes`                   |
| `notes`                | no                    | Limits users must know                                                                     |
| `files`                | yes                   | `{ "rules": "rules.json", "tests": "tests.json" }`                                         |
| `integrity`            | yes                   | `sha256:` hash of each file's canonical JSON                                               |

### Rules

Pack rules are ordinary [declarative rules](data-quality.md#declarative-rules), and the loader adds these requirements:

- The `id` starts with the pack id.
- At least one `reference`. Each names a manifest source in `source` and has a `citation` (article, section). Missing `url`s are filled in from the source.
- The `status` is not further along than the pack's.
- `applicability.jurisdictions`, if given, lies within the pack's; it defaults to the pack's.
- The check type is listed in `requires.checkTypes` and offered by the engine.
- Every rule gets the tag `pack:<id>`.

Packs typically use two check types:

- **`fact`** (core): a condition on a fact, such as `{ "type": "fact", "fact": "privacy.retentionDays", "min": 1 }`. It takes `equals`, `in`, `min`/`max` or `nonEmpty`, plus an optional `when` condition. When `when` doesn't hold, the result is `not_applicable`.
- **`personal-data`** (`@worldcheck/privacy`): a fact condition that applies only when matching personal data is detected. It takes `categories` (ids or prefixes such as `special.`), `sensitivity`, `then` (required) and `when`.

### Tests (`tests.json`)

Each case has a `name`, optional `datasets` and `context` (jurisdictions default to the pack's), and `expect`, which maps rule ids to outcomes. Every rule must appear in at least one case. `runPackTests(pack, createEngine)` runs them, with draft rules included.

### Lifecycle

| Status       | Meaning                                     | Needs                                         |
| ------------ | ------------------------------------------- | --------------------------------------------- |
| `draft`      | Written, not reviewed. Excluded by default. | —                                             |
| `reviewed`   | Checked by a qualified reviewer.            | a review with status `reviewed` or `approved` |
| `approved`   | Accepted for use.                           | a review with status `approved`               |
| `deprecated` | Kept for old pins; replaced.                | —                                             |

Only a person can change a pack's status, by adding a review and editing `status`. Nothing in WorldCheck promotes a pack automatically.

### Integrity and pinning

`integrity` holds the SHA-256 of each file's canonical JSON. Formatting and line endings don't matter, but any change to the content does. The loader refuses a pack whose files don't match. After editing a built-in pack, run `pnpm --filter @worldcheck/packs seal`; CI runs `seal:check`.

`loadPack(files, { version, digest })` refuses a pack that doesn't match the pinned version or digest. The digest covers the manifest (without `integrity`), rules and tests.

## Contributing a pack

1. Copy a skeleton pack and change the `id`, `sources` and `jurisdictions`.
2. Write each rule from the official text, with an exact article citation. Don't paraphrase provisions into rules they don't contain.
3. Add tests for pass, fail, unknown and not-applicable cases.
4. Run `pnpm --filter @worldcheck/packs seal`, then `pnpm test`.
5. Leave the status at `draft`. Moving it to `reviewed` needs a qualified reviewer, recorded in `reviews`.
