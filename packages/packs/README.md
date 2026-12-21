# @worldcheck/packs

Rule pack specification, validating loader and built-in **draft** packs for [WorldCheck](../../README.md): GDPR, Algeria Law 18-07, and skeletons for the California CCPA and Brazil LGPD.

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification. The built-in packs are drafts that no qualified lawyer has reviewed yet.

```ts
import { Engine } from '@worldcheck/core';
import { loadBuiltinPack, registerPack, withPackPins } from '@worldcheck/packs';
import { registerPrivacy } from '@worldcheck/privacy';

const pack = loadBuiltinPack('dz-18-07');
const engine = registerPack(registerPrivacy(new Engine()), pack);
const report = await engine.evaluate(
  { datasets },
  withPackPins({ jurisdictions: ['DZ'], facts }, [pack]),
  { includeDraft: true },
);
```

The specification, the fact vocabulary and the review process are in the [rule pack guide](../../docs/guide/rule-packs.md). Each pack's rules and sources are listed in its README under `packs/`.

## License

Apache-2.0
