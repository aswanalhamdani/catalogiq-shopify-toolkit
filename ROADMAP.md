# CatalogIQ roadmap

Priorities are proposals without delivery dates. Each milestone needs reproducible evidence before release.

| Priority | Change | Acceptance test |
| --- | --- | --- |
| 1 | Compare two saved audit results locally | Distinguish new, unresolved and cleared exceptions by stable identity. Reject incompatible schemas. |
| 2 | Shopify spreadsheet adapter | Round-trip a synthetic product with multiple variants. Preserve identifiers, escaped commas and empty cells. Flag missing inventory identities. |
| 3 | Larger imports | Measure memory and elapsed time across repeated multi-location fixtures. Keep the UI responsive and allow cancellation. |
| 4 | Guided mapping | Preview unmapped locations and duplicate SKUs before matching. Fail closed on ambiguity. |

The current tool reads a Shopify bulk JSONL export and normalized inventory and fitment CSV files. It exports review evidence. It does not produce an approved inventory import or write to a live store.
