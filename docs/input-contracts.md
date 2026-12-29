# Import contracts and release boundaries

## Catalog JSONL
Use a successfully completed, full product/variant bulk export from an authorized Shopify GraphQL Admin client. The provided query requests product id, handle, title and status; nested variants request id, title, sku, price, compareAtPrice, inventoryItem id and tracked. The bulk response represents nested variant connections as separate lines with the server-provided parent ID. The query kicks off an asynchronous **read operation**, not a catalog mutation. The workbench does not execute that query. Retrieve and verify the successful full result separately; never use partial results or expired authenticated download URLs.

```json
{"id":"gid://shopify/Product/1","title":"Fictional part","handle":"sample-part","status":"ACTIVE"}
{"id":"gid://shopify/ProductVariant/1","__parentId":"gid://shopify/Product/1","title":"Default","sku":"FICTION-1","price":"10.00","compareAtPrice":null,"inventoryItem":{"id":"gid://shopify/InventoryItem/1","tracked":true}}
```

The tool supports the specific query shape, not arbitrary bulk queries or standard Shopify product-import CSV. Shopify can represent other formats and GIDs; unsupported objects are flagged. The policy intentionally treats trimmed/case-normalized SKUs as unique identities; confirm that convention matches the business before using it. The price rule expects a nonnegative decimal string with up to two decimal places; adapt for currencies/price precision outside this convention. Zero price is advisory. Compare-at prices that do not exceed the selling price are advisory. Catalog-valid counts variants without blocking catalog defects, not whole catalog completeness or conversion performance.

## Snapshot CSV contracts
All four normalized sample files and headers are in `fixtures/`. CSV supports UTF-8 BOM, LF/CRLF, quoted commas, escaped quotes and multiline quoted fields. Invalid structure aborts import.

Shopify stock:
```csv
inventory_item_id,location_id,available,as_of
gid://shopify/InventoryItem/1,gid://shopify/Location/501,5,2026-12-28T12:00:00Z
```

ERP stock:
```csv
sku,location_id,available,as_of
FICTION-1,gid://shopify/Location/501,8,2026-12-28T12:00:00Z
```

Use the Shopify **available** inventory state, not on-hand, committed, incoming or aggregated total. Shopify inventory is item/location-specific. The source CSV is a documented normalization convention, not a native Shopify export. Explicitly map ERP warehouse IDs to Shopify Location GIDs outside this tool. Do not compare ERP on-hand to Shopify available. The two timestamps must be UTC ISO 8601, and within configured maximum relative skew (0–168 hours). Equal historical timestamps may be comparable but are not proof of freshness today. Signed safe integer quantities are preserved, not clamped.

A proposal is generated only after unambiguous catalog identity, unique location records, valid timestamps, tracked inventory and comparable snapshots. Formula-like CSV export cells receive a leading apostrophe. The JSON output contains original details. Imported values are treated as text; source files and report data should remain private. No inputs are persisted by the browser, though the user may choose to download a report.

Uncompared findings on the dashboard count non-comparable ERP groups, valid Shopify-only levels and tracked catalog items without Shopify rows. Counts are diagnostic findings, not necessarily unique item/location pairs. Bad Shopify rows have separate blocking exceptions. Matched + variance = compared pairs. No missing source is interpreted as zero inventory.

## Fitment CSV
```csv
sku,scope,year_from,year_to,make,model,engine
FICTION-1,VEHICLE,2020,2024,Atlas,T-Series,4.0L
FICTION-2,UNIVERSAL,,,,,
```

Vehicle ranges use inclusive integer years 1900–2100, non-empty make/model/engine. No guessing from descriptions. Mixed scopes, invalid ranges, unknown scopes and missing active-SKU fitment block. Duplicate universal entries and overlapping ranges for the same normalized configuration are advisory. Scope labels are user-confirmed input; there is no external compatibility verification. Year/make/model/engine is not sufficient for all vehicles (cab, transmission, submodel and exceptions may be needed). No coverage claim for catalog or vehicles beyond the supplied rows.

## Official references
- Shopify, [Bulk operations and JSONL parent linkage](https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/queries)
- Shopify, [InventoryItem fields and inventory levels](https://shopify.dev/docs/api/admin-graphql/latest/objects/InventoryItem)
- Shopify, [InventoryLevel and quantity states](https://shopify.dev/docs/api/admin-graphql/latest/objects/InventoryLevel)

Consult the applicable API version and scopes before running a query. This local project is compatible with the described export shape; it has not been connected to or verified against a real merchant.
