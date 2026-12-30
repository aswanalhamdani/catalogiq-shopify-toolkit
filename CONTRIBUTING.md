# Contributing to CatalogIQ

Use synthetic fixtures only. Leave merchant exports, credentials, customer details and private URLs out of issues, screenshots and test artifacts.

1. Open a focused issue with the failing rule, expected outcome and a minimal fictional input. For stock mismatches include location, timestamps and quantity definitions.
2. Branch from main. Add a failing regression test in tests/ before changing a rule. Keep the engine deterministic and independent of the UI.
3. Run `node --test tests/*.test.cjs`, `node compare.cjs` and `node tests/benchmark.cjs`. For UI changes run `python tests/browser_check.py` with Playwright and Chromium installed.
4. In the pull request include before/after behavior, compatibility risks and how to revert. Explain any change to CSV headers, proposal identity or CLI exit codes. Include a narrow screenshot for layout changes.

Reviewers should check missing snapshots, stale timestamps and ambiguous matches. Keep proposals review-only. No remote writes or uploads of audit inputs.
