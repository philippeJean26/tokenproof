# Contributing

Start with a small, reproducible design-system problem. For an issue, share a minimal synthetic token file, its pairs, the command, the expected result and the observed result. Remove client names, credentials and proprietary palettes. For UI problems include the browser, viewport and input method.

## Local checks

1. Use Node 22 or 24. Run `npm test` and `npm run audit:sample` at the root. No package installation is necessary.
2. Cover the failure with a regression test. Use `node --test --experimental-test-coverage` for local coverage of the CLI and engine.
3. Run `node bin/tokenproof.js examples/broken.json --pairs examples/pairs.json --out review` with a new folder name. Expect exit 1, two reports, no CSS and four findings. Open the HTML and inspect the pair statuses.
4. For browser changes open `demo/index.html` from disk. Use Tab and Enter to try the suggested pair, undo it and edit the JSON. Verify invalid JSON focuses the input and disables downloads. Check the demo and HTML report at 320 px and desktop width, including keyboard access to wide tables. Review with a screen reader when available.

Keep the browser and CLI on the same engine. Preserve deterministic output, accessible text equivalents and useful error paths. Explain new dependencies and changes to the supported DTCG profile. Include source links for specification changes, synthetic examples, tests and relevant documentation in a focused pull request. Disclose substantial AI assistance and verify generated changes yourself.

## Before first publication

Jean should review the license, provisional name, sample data, CI permissions and intended maintenance commitment. The repository has no required external services. The package is marked private to prevent accidental npm publication. Publishing a source repository does not require changing that flag.
