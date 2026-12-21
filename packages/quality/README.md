# @worldcheck/quality

Data quality rules and the `json-schema` check type for [WorldCheck](../../README.md).

> WorldCheck results are technical and policy evaluations of the data and facts supplied. They are not legal advice, not a legal compliance determination and not a certification.

```ts
import { createReadStream } from 'node:fs';
import { Engine, csvDataset, formatReport } from '@worldcheck/core';
import { registerQuality } from '@worldcheck/quality';

const customers = await csvDataset('customers', createReadStream('customers.csv'));
const engine = registerQuality(new Engine());
const report = await engine.evaluate({ datasets: [customers] });
console.log(formatReport(report));
```

The 19 rules are heuristics: they look for missing values, duplicates, placeholders, malformed emails, dates, phone numbers, country and currency codes, URLs and amounts. They find fields by name, so a rule with no matching field reports `not_applicable`. Reports show field paths and masked values, never raw values.

The rule list and the `json-schema` check are described in the [data quality guide](../../docs/guide/data-quality.md).

## License

Apache-2.0
