# TokenProof

Check a palette change before it reaches a component. TokenProof follows design token aliases, checks text against the surfaces where it appears and exports CSS only after the audit passes.

**v0.1.0** is a new, AI-assisted project. Jean is the intended owner and maintainer. The name is provisional. MIT licensed, zero runtime dependencies. [Guía en español](README.es.md).

## Try a regression

Open [demo/index.html](demo/index.html) locally after extracting the whole repository. No server, install, analytics or file upload is required.

A link uses `brand.sky` on white. It still resolves and compiles, yet its contrast falls below the AA target. Choose **Try brand.blue** to test a passing foreground, then **Undo change**. This changes only the configured pair. To fix the semantic token itself, change `text.link` to reference `{brand.blue}`, run the audit again and download CSS. Review any other uses of that token before shipping.

## Run the CLI

Use Node.js 22 or 24 from the repository root. No install step is needed.

```sh
npm test
node bin/tokenproof.js examples/tokens.json --pairs examples/pairs.json --out out
node bin/tokenproof.js examples/broken.json --pairs examples/pairs.json
```

The first audit writes `report.json`, `report.html` and `tokens.css` into a **new directory**. Choose a fresh name for each run. Its parent must exist. The second audit intentionally exits 1. It prints a cycle, a missing token, a blocked pair and a contrast failure in JSON.

| Exit | Meaning | Output |
| --- | --- | --- |
| 0 | All requested checks passed | JSON on stdout, or both reports and CSS with `--out` |
| 1 | Audit issues | JSON on stdout, or both reports without CSS with `--out` |
| 2 | CLI arguments, JSON syntax or I/O error | Diagnostic on stderr. Discard any partial output. |

Use `-` for either input to read stdin. Without `--pairs`, only the token graph, values and CSS names are checked. In CI, keep the pair file next to the tokens and run the same command on every change. The [included workflow](.github/workflows/ci.yml) runs the tests and a clean example.

## Define the pairs that actually appear together

Use an array of objects. Both paths are required. Paths are case-sensitive and use dots without braces. Defaults are `AA` and `normal`.

```json
[
  { "foreground": "text.link", "background": "palette.paper" },
  { "foreground": "text.body", "background": "palette.paper", "level": "AAA", "usage": "large" }
]
```

| Text | AA | AAA |
| --- | --- | --- |
| Normal | 4.5∶1 | 7∶1 |
| Large | 3∶1 | 4.5∶1 |

Choose `large` only if the rendered type qualifies under [WCAG 2.2](https://www.w3.org/TR/WCAG22/#large-scale). Decisions use the full [relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance) ratio. Visible numbers are truncated to two decimals. Translucent foregrounds are composited in encoded sRGB over opaque backgrounds. Transparent backgrounds are blocked because the underlying surface is unknown.

For a failing pair TokenProof searches existing opaque colors for the smallest Euclidean distance to the foreground's RGB channels among passing options. Ties use token path order. This simple heuristic is not perceptually uniform and does not infer brand intent. A missing candidate returns `null`. Check all component states, gradients, actual text sizes and layering in the UI. Passing this audit alone cannot establish WCAG conformance.

## Supported profile

This is a focused subset of the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/) and [color module](https://www.designtokens.org/tr/2025.10/color/). See [tokens.json](examples/tokens.json) for a complete input.

- One JSON document with named groups and tokens. A token has `$value`. Its `$type` may come from its group. Untyped aliases can use the target type. Explicit or inherited mismatches fail.
- Whole-token aliases such as `{gap.$root}`, missing references and cycles. Group paths require an explicit `.$root`. Nesting is limited to 64 path segments.
- Finite `number`, `dimension` with px or rem, and `duration` with ms or s. Dimensions and durations use objects such as `{ "value": 8, "unit": "px" }`.
- `color` supports `srgb`, three numeric components and optional alpha, all in [0, 1]. Optional six-digit `hex` is syntax-checked only. Components control calculations. Legacy 3/4/6/8 digit hex strings are also accepted as an extension.
- Unsupported types, other color spaces, `none`, `$extends`, JSON Pointer and composites are outside v0.1. Metadata in `$description`, `$deprecated` and `$extensions` is ignored. JSON parsing uses the last occurrence of a duplicate key.
- CSS uses modern `color(srgb …)` and resolved literals. Paths sort by JavaScript code unit order. Lowercased paths collapse runs outside ASCII letters and digits into hyphens and trim edge hyphens. Empty names and collisions block export. Rename the affected tokens before retrying.

## Reuse the engine

```js
const { audit, toHTML, toCSS } = require('./src');
const result = audit(require('./examples/tokens.json'), require('./examples/pairs.json'));
const html = toHTML(result);
if (result.ok) console.log(toCSS(result));
```

`audit(document, pairs = [])` accepts parsed JSON and returns a serializable report with `schemaVersion`, `ok`, `summary`, `issues`, `checks` and resolved `tokens`. Match issue `code` and `path`, not prose. Each valid pair has its input index and a `pass`, `fail` or `blocked` status. Malformed pairs produce `CONFIG` issues. Use the renderers with the engine's own result. `toCSS` throws on failed audits.

Reports can include token names and values. Review them before sharing. Keep inputs reasonably sized. Parsing is in memory and suggestion search scans the palette for each failed pair.

[Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [MIT license](LICENSE)
