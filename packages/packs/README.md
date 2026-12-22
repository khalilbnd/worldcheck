# @worldcheck/packs

Jurisdiction rule packs for [WorldCheck](https://www.npmjs.com/package/@worldcheck/core): the pack specification, a validating loader, and four built-in packs (GDPR, Algeria Law 18-07, California CCPA and Brazil LGPD). **All four are drafts.**

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification. The built-in packs are drafts that no qualified lawyer has reviewed yet. Passing their checks does not establish compliance with any law.

## Install

```sh
npm install @worldcheck/core@next @worldcheck/privacy@next @worldcheck/packs@next
```

The packs use the `personal-data` check type from [`@worldcheck/privacy`](https://www.npmjs.com/package/@worldcheck/privacy), so register privacy first.

## Quick start

```ts
import { Engine, jsonDataset, formatReport } from '@worldcheck/core';
import { registerPrivacy } from '@worldcheck/privacy';
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';

const customers = jsonDataset('customers', [{ id: 1, email: 'ana@example.com' }]);
const facts = { privacy: { lawfulBasis: 'contract', retentionDays: 730 } };

const gdpr = loadBuiltinPack('gdpr'); // validated and hash-checked
const engine = registerPack(registerPrivacy(new Engine()), gdpr);

const report = await engine.evaluate(
  { datasets: [customers] },
  withPackPins({ jurisdictions: ['EU'], facts }, [gdpr]), // records the pack version in the report
  { tags: ['pack:gdpr'], includeDraft: true }, // draft rules only run when asked
);
console.log(formatReport(report));
```

Facts you don't supply give `unknown`, naming the missing fact, never `pass`. The text report also warns when its results come from draft rules that nobody has reviewed.

## Built-in packs

| Id           | Jurisdiction              | Coverage | Rules | Status |
| ------------ | ------------------------- | -------- | ----- | ------ |
| `gdpr`       | `EU`                      | partial  | 11    | draft  |
| `dz-18-07`   | `DZ` (Algeria, Law 18-07) | partial  | 8     | draft  |
| `us-ca-ccpa` | `US-CA` (California)      | skeleton | 3     | draft  |
| `br-lgpd`    | `BR` (Brazil)             | skeleton | 4     | draft  |

Every rule cites an article of a declared source. Each pack's rules, sources and limits are listed in `packs/<id>/README.md` inside this package. The Algeria article citations still need checking against the official Journal officiel text.

A rule applies only to its pack's jurisdictions: under an `EU` context the Algeria rules report `not_applicable`. With no jurisdictions in the context, applicability is `unknown`.

## Facts

Most legal obligations can't be read from data, so packs check facts you supply. All packs share one vocabulary, so the same facts can be evaluated for any jurisdiction:

| Fact                                                                                                 | Type    | Meaning                                                                                                                        |
| ---------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `privacy.lawfulBasis`                                                                                | text    | `consent`, `contract`, `legal-obligation`, `vital-interests`, `public-task` or `legitimate-interests`                          |
| `privacy.consent.recorded`                                                                           | boolean | Consent records are kept                                                                                                       |
| `privacy.specialCategoryBasis`                                                                       | text    | Basis recorded for special-category data                                                                                       |
| `privacy.retentionDays`                                                                              | number  | Retention period in days                                                                                                       |
| `privacy.recordsOfProcessing`                                                                        | boolean | A record of processing activities is maintained                                                                                |
| `privacy.declaredFields`                                                                             | list    | Declared personal data fields, as `dataset.path`                                                                               |
| `privacy.noticeProvided`                                                                             | boolean | A privacy notice is given at collection                                                                                        |
| `privacy.breachNotificationHours`                                                                    | number  | Deadline for notifying the authority of a breach                                                                               |
| `privacy.dpo.required`, `privacy.dpo.designated`                                                     | boolean | A data protection officer is needed / designated                                                                               |
| `privacy.dpia.completed`                                                                             | boolean | An impact assessment was completed                                                                                             |
| `processing.largeScale`                                                                              | boolean | The processing is large-scale                                                                                                  |
| `transfers.outsideJurisdiction`                                                                      | boolean | Data leaves the jurisdiction                                                                                                   |
| `transfers.mechanism`                                                                                | text    | `adequacy-decision`, `standard-contractual-clauses`, `binding-corporate-rules`, `other-appropriate-safeguards` or `derogation` |
| `security.encryptionAtRest`                                                                          | boolean | Stored personal data is encrypted                                                                                              |
| `marketing.directMarketing`, `marketing.priorConsent`                                                | boolean | Direct marketing is sent / with prior consent                                                                                  |
| `dz.anpdp.formalityReference`                                                                        | text    | Reference of the declaration or authorisation filed with Algeria's ANPDP                                                       |
| `dz.anpdp.sensitiveDataAuthorisation`, `dz.anpdp.transferAuthorisation`                              | text    | ANPDP authorisation references                                                                                                 |
| `us-ca.sellsOrShares`, `us-ca.optOutLink`, `us-ca.sensitiveUseBeyondPermitted`, `us-ca.limitUseLink` | boolean | California opt-out and limit-use facts                                                                                         |

Facts are your statements; WorldCheck can't verify them. Reports never repeat fact values, only their names and the condition checked.

## Writing a pack

A pack is a folder holding data only, never code:

```
pack.json    manifest: id, version, status, coverage, jurisdictions, sources, reviews, file hashes
rules.json   declarative rules, each citing a source and article
tests.json   test cases: datasets, context, and the outcome expected from each rule
```

```ts
import { loadPackDirectory } from '@worldcheck/packs/node';
import { runPackTests } from '@worldcheck/packs';

const pack = await loadPackDirectory('./my-pack', {
  digest: 'sha256:…', // optional: refuse the pack unless it matches this exact content
});
const results = await runPackTests(pack, () => registerPrivacy(new Engine()));
```

The loader checks everything and reports every problem at once:

- the manifest against the specification, and each file against its SHA-256 hash in `integrity`;
- pinned `version` and `digest`, if given;
- that every rule cites a declared source with an article;
- the lifecycle: a pack marked `reviewed` or `approved` needs a recorded review, and no rule can be further along than its pack;
- that the engine version satisfies `requires.engine`, and the check types used are available;
- that every rule has at least one test.

Statuses are `draft`, `reviewed`, `approved` and `deprecated`. Only a person can change a pack's status, by recording a review in the manifest; nothing promotes a pack automatically. Draft rules run only with `includeDraft: true`.

## API

- `loadBuiltinPack(id, options?)`, `BUILTIN_PACK_IDS`, `BUILTIN_PACK_FILES`.
- `loadPack({ manifest, files }, options?)`: loads a pack from in-memory files. Options: `version`, `digest`, `engineVersion`, `checkTypes`.
- `loadPackDirectory(dir, options?)` from `@worldcheck/packs/node`: loads a pack from disk (Node.js only).
- `registerPack(engine, pack)`, `withPackPins(context, packs)`, `runPackTests(pack, createEngine)`.
- `sealPack(manifest, files)`: computes the file hashes for `integrity`. `packDigest(manifest, rules, tests)`: the digest to pin.
- `satisfiesRange(version, range)`, `PackError`, `PACK_SPEC_VERSION`.

## License

Apache-2.0
