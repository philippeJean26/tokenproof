# Roadmap

These are proposals for review. No release dates or adoption claims are implied.

## Next feedback cycle

- Ask a designer and an engineer to try a synthetic theme change independently. Record which findings they can fix without guidance and where the workflow breaks.
- Check keyboard navigation and announcements in Firefox with NVDA and Safari with VoiceOver. Add reproducible browser checks to CI if the maintenance cost is acceptable.
- Explore exporting edited pair configurations and showing all semantic aliases affected by a palette change. Keep source edits explicit and reversible.

## Later, driven by real examples

- Evaluate JSON Pointer, group extensions and multi-file themes against DTCG fixtures before expanding the supported profile.
- Compare color conversion strategies for wide-gamut palettes with out-of-gamut test vectors.
- Consider a versioned report schema and baseline comparison so teams can distinguish new regressions from existing findings.

## How to evaluate usefulness

Keep a public changelog once releases exist. Link to reproducible reports, fixes confirmed by maintainers and integrations shared with permission. Track false positives as carefully as detected regressions. Avoid collecting telemetry from local token files.
