# @worldcheck/privacy

Personal data detection with confidence scores, data classification, masking, keyed pseudonymization and privacy rules for [WorldCheck](../../README.md).

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

```ts
import { Engine, formatReport } from '@worldcheck/core';
import { registerPrivacy } from '@worldcheck/privacy';

const engine = registerPrivacy(new Engine());
const report = await engine.evaluate({ datasets: [customers, orders] });
console.log(formatReport(report));
```

Reports show field paths, masked values, categories and confidence scores, never raw values. See the [privacy and integrity guide](../../docs/guide/privacy-integrity.md).

## License

Apache-2.0
