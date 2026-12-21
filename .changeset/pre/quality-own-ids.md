---
'@worldcheck/quality': patch
---

`quality.ids.unique` also checks a field named after its dataset, such as `customer_id` in `customers`. A field named after another dataset (`customer_id` in `orders`) is a reference and may still repeat.
