# CatalogIQ

Original project by Aswan Alhamdani — [AswanAlhamdani.com](https://aswanalhamdani.com/) · [ORCID iD](https://orcid.org/0009-0004-0637-9135)

[![DOI 10.5281/zenodo.25808225](https://zenodo.org/badge/DOI/10.5281/zenodo.25808225.svg)](https://doi.org/10.5281/zenodo.25808225)

**Which inventory differences should stop a catalog release?** Compare Shopify variants, warehouse quantities and vehicle compatibility rules in your browser. Inspect the evidence for each exception before deciding what to change.

[Download fictional samples](catalogiq-samples.zip) · [Before and after](comparison.json) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

## Try a one-minute audit

1. Open the demo and inspect the **13 blockers** across 16 fictional variants.
2. Open inventory proposals. For AT-100 at location 501, the storefront shows 12 units and the ERP shows 16. The proposed difference is +4. Confirm the location and count before acting.
3. Export the JSON plan for review. The app leaves the source data unchanged. Use fictional inputs on shared computers.

### What changes after a recount?

This isolated example uses one SKU at one location. An independent fictional count confirms 16 units. The second run uses a copy of the snapshot in memory.

| Check | Original | After recount |
| --- | ---: | ---: |
| Storefront quantity | 12 | 16 |
| ERP quantity | 16 | 16 |
| Inventory proposals | 1 | 0 |
| Decision | Hold | Ready for manual review |

Run `node compare.cjs` to reproduce [both reports](comparison.json). Clearing this one example does not clear the full demo.

### Scale test

The [original benchmark](evidence/benchmark.json) and [repeat run](benchmark-recheck.json) each checked 10,000 synthetic variants at one location. Both found the 100 planted differences and 9,900 matches. Median local parse and audit times were 214 ms and 706 ms respectively across five measured runs each. Hardware and load affect timing. The benchmark excludes rendering, network access and merchant workloads.

![CatalogIQ control center](preview/desktop.png)

For a storefront example, see [how to recheck vehicle fitment when a buyer changes trucks](https://aswanalhamdani.com/notes/fitment). A catalog can pass an import and still leave a stale compatibility badge in a saved cart.

## What it demonstrates

| Operational risk | Implemented control |
| --- | --- |
| Wrong product or SKU identity | Shopify Product/Variant GID joins; normalized SKU uniqueness; parent, inventory item and price validation |
| Inconsistent availability | Exact inventory-item/location matching; explicit ERP location mapping; signed quantity comparison; snapshot time-skew threshold |
| Uncontrolled stock adjustment | Review-only proposal with expected current value, target, delta, source timestamps and immutable identifiers; no write endpoint |
| Incorrect vehicle scope | Explicit UNIVERSAL/VEHICLE rules; year, make, model and engine validation; mixed scope and overlap detection |
| Incomplete evidence | Missing optional sources remain "not checked"; ambiguous or malformed observations block review rather than infer zero |
| Uncontrolled processing | Deterministic contract tests, syntax/coverage gates, repeatable browser checks, machine-readable review outputs |

All demonstration fixtures are fictional. No employer code, merchant records, store credentials or proprietary fitment data are included. This independent project was developed with AI assistance for the professional portfolio. It is not an official Shopify app or a production integration.

## Run locally

Open `index.html` in a modern browser. No package installation, server, backend, analytics, authentication or network request is required. To edit in Dreamweaver, open this folder as a local site. HTML, CSS and JavaScript are separate source files.

The demo includes 12 fictional products and 16 variants; it intentionally returns **hold** with 13 blockers, 3 warnings and four review-only inventory proposals. Click an exception to see the reason, identifiers and recommended review; check the inventory view for exact signed differences. Start a new audit for your local files (clears the demo). Download source templates or the local JSON/CSV result.

### CLI

Requires Node.js 22+ (locally verified with 24.24.0).

```bash
node cli.cjs --demo --json review.json --csv exceptions.csv
node cli.cjs --catalog products.jsonl --shop shopify.csv --erp erp.csv --fitment fitment.csv --max-skew 24 --json candidate.json
```

Exit codes: **0** complete supplied checks with no blockers (manual review still required); **1** invalid input or output error; **2** hold due to blocking exceptions; **3** incomplete audit with missing optional sources and no blockers. The CLI refuses to overwrite input or existing output files. An intentional hold is not a runtime crash.

## Input contracts

See [input contracts and limitations](docs/input-contracts.md). Start with [the read-only catalog bulk query](docs/shopify-catalog-bulk-query.graphql), using an independently authorized GraphQL client. CatalogIQ never calls it or stores credentials.

- Catalog: Shopify Admin GraphQL bulk JSONL product and variant nodes; parent links via `__parentId`.
- Shopify inventory: **normalized CSV**, not a native bulk output. Provide inventoryItem ID, Location ID, available, UTC as_of.
- ERP inventory: **normalized CSV**, with explicit Shopify location GID and comparable available quantity.
- Fitment: **local CSV convention**, not ACES/PIES or manufacturer-certified catalog format.

Limits: 10 MiB per file; 50,000 data rows or JSONL lines. Current browser/CLI process whole inputs in memory. Only use complete catalog exports, verified location mappings and authorized data. No credentials belong in any input file. Do not publish actual imported data or exports.

## Architecture, evidence and delivery

- [Architecture and production extension](docs/architecture.md)
- [Input contracts and review boundaries](docs/input-contracts.md)
- [Verification report](docs/verification.md)
- [Raw local test output](evidence/test-results.txt)
- [Local 10,000-variant benchmark](evidence/benchmark.json)
- [Synthetic demo report](evidence/demo-review.json)
- [GitHub Actions workflow](.github/workflows/verify.yml)

Run the 37 local contract/CLI tests and coverage gate:

```bash
node --test --experimental-test-coverage --test-coverage-include=engine.js --test-coverage-lines=95 --test-coverage-branches=90 --test-coverage-functions=95 tests/*.test.cjs
node tests/benchmark.cjs
```

Browser test (Python Playwright installed separately):

```bash
python -m pip install playwright==1.62.0
python -m playwright install --with-deps chromium
python tests/browser_check.py
```

The CI matrix checks Node 22 and 24, and a separate Chromium workflow checks import, filtering, export, responsive layout and local-only behavior. **All three jobs passed** in [GitHub Actions run #1](https://github.com/aswanalhamdani/catalogiq-shopify-toolkit/actions/runs/52426416014) on December 28, 2026 (release commit `4383e79`). The run generated three downloadable verification artifacts. One non-blocking runner deprecation warning concerns `actions/setup-python@v5`.

**Release status:** published as an independent portfolio project with review-only functionality, not a production deployment, official Shopify app or claim of merchant adoption. No license has been selected; public source visibility does not grant a general redistribution license.

## License

Original code and documentation are covered by the [Aswan Alhamdani Visible Attribution License 1.0](LICENSE). Keep the linked credit visible in modified and hosted versions.
