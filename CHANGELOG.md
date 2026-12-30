# Changelog

## 1.0.0

First packaged release of the local audit workbench.

- Check Shopify product and variant identity, pricing, location inventory, snapshot age and vehicle compatibility.
- Inspect discrepancies in the browser or export JSON review plans and CSV exceptions from the CLI.
- Reproduce a single-location recount with `node compare.cjs` and the large synthetic run with `node tests/benchmark.cjs`.
- Download the four fictional input files together in [catalogiq-samples.zip](catalogiq-samples.zip).

This release does not write to a store. Use a new output path for each CLI export.
