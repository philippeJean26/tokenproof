'use strict';

// This file is also loaded directly by the offline demo.
const TokenProof = (() => {
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const unit = value => Number.isFinite(value) && value >= 0 && value <= 1;
  const types = new Set(['number', 'dimension', 'duration', 'color']);
  const metadata = new Set(['$type', '$description', '$extensions', '$deprecated']);
  const pathParts = name => name.split('.').every(part =>
    part === '$root' || (part.trim() && !part.startsWith('$') && !/[{}]/.test(part)));

  function parseColor(value) {
    // Accept legacy hex alongside DTCG sRGB objects.
    if (typeof value === 'string' && /^#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(value)) {
      let hex = value.slice(1);
      if (hex.length < 5) hex = [...hex].map(c => c + c).join('');
      if (hex.length === 6) hex += 'ff';
      return hex.match(/../g).map(c => parseInt(c, 16) / 255);
    }
    if (!object(value) || value.colorSpace !== 'srgb') return null;
    const { components, alpha = 1, hex } = value;
    if (!Array.isArray(components) || components.length !== 3 || !components.every(unit)) return null;
    if (hex !== undefined && (typeof hex !== 'string' || !/^#[\da-f]{6}$/i.test(hex))) return null;
    if (Object.keys(value).some(k => !['components', 'colorSpace', 'alpha', 'hex'].includes(k))) return null;
    return unit(alpha) ? [...components, alpha] : null;
  }

  function literal(type, value) {
    if (type === 'color') {
      const rgba = parseColor(value);
      if (!rgba) return null;
      const channels = rgba.slice(0, 3).join(' ');
      const opacity = rgba[3] === 1 ? '' : ' / ' + rgba[3];
      return { type, rgba, css: 'color(srgb ' + channels + opacity + ')' };
    }
    if (type === 'number') return Number.isFinite(value) ? { type, css: String(value) } : null;
    const units = type === 'dimension' ? ['px', 'rem'] : ['ms', 's'];
    if (!object(value) || Object.keys(value).length !== 2 || !Number.isFinite(value.value)
        || !units.includes(value.unit)) return null;
    return { type, css: value.value + value.unit };
  }

  function collect(root, error) {
    const tokens = new Map();

    function visit(node, path, inherited, depth) {
      const at = path || '/';
      if (!object(node)) return error('STRUCTURE', at, 'Expected a token or group object.');
      if (depth > 64) return error('DEPTH', at, 'Use at most 64 path segments.');
      const token = Object.hasOwn(node, '$value');
      const type = Object.hasOwn(node, '$type') ? node.$type : inherited;
      if (Object.hasOwn(node, '$type') && !types.has(type)) {
        error('TYPE', at, 'Use color, dimension, duration or number for $type.');
      }
      if (token && !path) return error('STRUCTURE', at, 'Wrap the token in a named group entry.');
      if (token) tokens.set(path, { type, value: node.$value });

      for (const key of Object.keys(node).sort()) {
        if (metadata.has(key) || key === '$value') continue;
        const child = path ? path + '.' + key : key;
        if (key.startsWith('$') && key !== '$root') {
          error('UNSUPPORTED', at, 'Unsupported property ' + key + '.');
        } else if (token) {
          error('STRUCTURE', at, 'A token cannot contain child ' + key + '.');
        } else if (key.includes('.') || !pathParts(key)) {
          error('NAME', child, 'Use a nonempty name without braces, dots or a leading $.');
        } else if (key === '$root' && !(object(node[key]) && Object.hasOwn(node[key], '$value'))) {
          error('STRUCTURE', child, '$root must be a token.');
        } else {
          visit(node[key], child, type, depth + 1);
        }
      }
    }
    visit(root, '', undefined, 0);
    if (!tokens.size) error('EMPTY', '/', 'Include at least one named token with $value.');
    return tokens;
  }

  // Each alias has one outgoing edge. Walk chains iteratively, memoizing failures
  // as well as values so even long chains and shared cycles are visited once.
  function resolve(tokens, error) {
    const results = new Map();
    for (const start of tokens.keys()) {
      if (results.has(start)) continue;
      const chain = [];
      const seen = new Map();
      let path = start;
      let result = null;
      while (true) {
        if (results.has(path)) {
          result = results.get(path);
          break;
        }
        if (seen.has(path)) {
          const loop = chain.slice(seen.get(path)).concat(path);
          error('CYCLE', path, 'Break the alias cycle ' + loop.join(' → ') + '.');
          break;
        }
        const { type, value } = tokens.get(path);
        if (typeof value === 'string' && /[{}]/.test(value)) {
          const target = /^\{([^{}]+)\}$/.exec(value)?.[1];
          if (!target || !pathParts(target)) {
            error('REFERENCE', path, 'Use a whole-token reference like {palette.ink}.');
            results.set(path, null);
            break;
          }
          if (!tokens.has(target)) {
            error('MISSING', path, 'No token at ' + target + '. Check spelling or append .$root for a group root.');
            results.set(path, null);
            break;
          }
          seen.set(path, chain.length);
          chain.push(path);
          path = target;
          continue;
        }
        if (type === undefined) error('TYPE', path, 'Declare a $type on this token or its group.');
        if (types.has(type)) {
          result = literal(type, value);
          if (!result) error('VALUE', path, 'Invalid or unsupported ' + type + ' value.');
        }
        results.set(path, result);
        break;
      }
      for (const alias of chain.reverse()) {
        const { type } = tokens.get(alias);
        if (result && type !== undefined && type !== result.type) {
          error('TYPE_MISMATCH', alias, 'Referenced token has type ' + result.type + '.');
          result = null;
        }
        results.set(alias, result);
      }
    }
    return results;
  }

  function luminance(rgb) {
    const linear = rgb.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  function ratio(fg, bg) {
    const composite = bg.slice(0, 3).map((c, i) => fg[i] * fg[3] + c * (1 - fg[3]));
    const a = luminance(composite);
    const b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // Suggest an existing opaque foreground. Ties use sorted token paths.
  function suggest(colors, fg, bg, min) {
    let best = Infinity;
    let candidate = null;
    for (const color of colors) {
      if (color.rgba[3] !== 1) continue;
      const distance = color.rgba.slice(0, 3).reduce((sum, c, i) => sum + (c - fg[i]) ** 2, 0);
      if (distance >= best) continue;
      const contrast = ratio(color.rgba, bg);
      if (contrast >= min) {
        candidate = { foreground: color.path, ratio: contrast };
        best = distance;
      }
    }
    return candidate;
  }

  function checkPairs(pairs, resolved, colors, error) {
    const checks = [];
    if (!Array.isArray(pairs)) {
      error('CONFIG', 'pairs', 'Expected a JSON array of contrast pairs.');
      return checks;
    }
    pairs.forEach((pair, index) => {
      const at = 'pairs[' + index + ']';
      const keys = ['foreground', 'background', 'level', 'usage'];
      if (!object(pair) || Object.keys(pair).some(k => !keys.includes(k))) {
        return error('CONFIG', at, 'Use only foreground, background, level and usage.');
      }
      const { foreground, background, level = 'AA', usage = 'normal' } = pair;
      if (![foreground, background].every(s => typeof s === 'string' && pathParts(s))
          || !['AA', 'AAA'].includes(level) || !['normal', 'large'].includes(usage)) {
        return error('CONFIG', at, 'Provide two token paths, AA or AAA, and normal or large text.');
      }
      const min = level === 'AA' ? (usage === 'large' ? 3 : 4.5) : (usage === 'large' ? 4.5 : 7);
      const check = { index, foreground, background, level, usage, min, ratio: null, status: 'blocked' };
      checks.push(check);
      const fg = resolved.get(foreground)?.rgba;
      const bg = resolved.get(background)?.rgba;
      if (!fg || !bg) {
        const missing = [!fg && foreground, !bg && background].filter(Boolean);
        return error('PAIR_COLOR', at, 'Expected resolved color tokens at ' + missing.join(', ') + '.');
      }
      if (bg[3] !== 1) return error('BACKGROUND', at, 'Use an opaque background for ' + background + '.');
      check.ratio = ratio(fg, bg);
      check.status = check.ratio >= min ? 'pass' : 'fail';
      if (check.status === 'fail') {
        check.suggestion = suggest(colors, fg, bg, min);
        error('CONTRAST', at, foreground + ' on ' + background + ' falls below ' + min + ':1.');
      }
    });
    return checks;
  }

  function audit(document, pairs = []) {
    const issues = [];
    const error = (code, path, message) => { issues.push({ code, path, message }); };
    const source = collect(document, error);
    const resolved = resolve(source, error);
    const tokens = [];
    const names = new Map();
    for (const path of [...source.keys()].sort()) {
      const result = resolved.get(path);
      if (!result) continue;
      const slug = path.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const variable = '--' + slug;
      if (!slug) error('CSS_NAME', path, 'Include an ASCII letter or digit in the path.');
      else if (names.has(variable)) error('CSS_COLLISION', path, variable + ' also maps to ' + names.get(variable) + '.');
      else names.set(variable, path);
      const value = source.get(path).value;
      const alias = typeof value === 'string' && value.startsWith('{') ? value.slice(1, -1) : null;
      tokens.push({ path, variable, alias, ...result });
    }
    const checks = checkPairs(pairs, resolved, tokens.filter(t => t.rgba), error);
    return {
      schemaVersion: 1,
      ok: issues.length === 0,
      summary: { total: source.size, resolved: tokens.length, passed: checks.filter(c => c.status === 'pass').length },
      issues, checks, tokens
    };
  }

  function toCSS(report) {
    if (!report.ok) throw new Error('Resolve all audit issues before exporting CSS.');
    return ':root {\n' + report.tokens.map(t => '  ' + t.variable + ': ' + t.css + ';').join('\n') + '\n}\n';
  }

  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

  // Truncate only for display so 4.4999 never appears to meet 4.5.
  function formatRatio(value) {
    return value === null ? 'Unavailable' : (Math.floor(value * 100) / 100).toFixed(2) + ':1';
  }

  function toHTML(report) {
    const { summary, issues, checks, tokens } = report;
    const table = (caption, headers, rows) => `
      <div class="scroll" role="region" aria-label="${caption}" tabindex="0">
      <table><caption>${caption}</caption>
      <thead><tr>${headers.map(h => '<th scope="col">' + h + '</th>').join('')}</tr></thead>
      <tbody>${rows.map(([first, ...cells]) => '<tr><th scope="row">' + escape(first)
        + '</th>' + cells.map(v => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('')}</tbody>
      </table></div>`;
    const rows = checks.map(c => [
      'pairs[' + c.index + ']', c.foreground + ' on ' + c.background,
      c.level + ' ' + c.usage + ' · ' + c.min + ':1', formatRatio(c.ratio), c.status,
      c.suggestion ? c.suggestion.foreground + ' (' + formatRatio(c.suggestion.ratio) + ')' : '—'
    ]);
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>TokenProof audit · ${report.ok ? 'Passed' : 'Needs review'}</title>
<style>
body{font:1rem/1.55 system-ui;color:#142652;max-width:68rem;margin:auto;padding:4vw}
h1{font-size:clamp(2rem,5vw,3.5rem);letter-spacing:-.045em;margin:0}
li{padding:.4rem 0}code{font-size:1rem}li,th,td{overflow-wrap:anywhere}
.scroll{overflow:auto;margin:1rem 0 2rem}table{border-collapse:collapse;width:100%;min-width:42rem}
caption{text-align:left;padding:.5rem 0;font-weight:bold}
th,td{padding:.7rem;border-bottom:1px solid #b8c5dd;text-align:left}thead{background:#edf3ff}
:focus-visible{outline:3px solid #314be7}h2{margin-top:2rem}
@media print{table{min-width:0;font-size:9pt}tr{break-inside:avoid}.scroll{overflow:visible}}
</style></head><body><main>
<h1>TokenProof audit</h1>
<p><strong>${report.ok ? 'Passed' : 'Needs review'}</strong> · ${summary.resolved} of ${summary.total} tokens resolved · ${issues.length} issues</p>
<h2>Findings</h2>
${issues.length ? '<ol>' + issues.map(i => '<li><code>' + escape(i.code) + ' · ' + escape(i.path) + '</code> — ' + escape(i.message) + '</li>').join('') + '</ol>' : '<p>No issues detected within the supported profile.</p>'}
<h2>Text contrast</h2>
${rows.length ? '<p>WCAG 2.2 thresholds use full precision. Displayed ratios are truncated. Check candidate colors in context.</p>' + table('Configured pairs', ['Pair','Text on background','Target','Ratio','Result','Candidate text'], rows) : '<p>No valid pairs configured. Contrast was not checked.</p>'}
<h2>Tokens</h2>
${tokens.length ? table('Resolved values', ['Path','References','Type','CSS name','Value'], tokens.map(t => [t.path,t.alias ?? '—',t.type,t.variable,t.css])) : '<p>No tokens resolved.</p>'}
</main></body></html>\n`;
  }

  return { audit, toCSS, toHTML, formatRatio };
})();

if (typeof module !== 'undefined') module.exports = TokenProof;
else globalThis.TokenProof = TokenProof;
