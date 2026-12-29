'use strict';

const { audit, formatRatio, toCSS, toHTML } = globalThis.TokenProof;
const get = id => document.getElementById(id);
const source = get('source');
const pairs = get('pairs');
const statusText = get('status');
const downloads = [get('json'), get('html'), get('css')];
const example = `{
  "brand": {
    "$type": "color",
    "ink": { "$value": "#142652" },
    "blue": { "$value": "#314be7" },
    "sky": { "$value": "#90b0fb" },
    "ice": { "$value": "#e2ecff" },
    "paper": { "$value": "#ffffff" }
  },
  "text": {
    "link": { "$value": "{brand.sky}" },
    "body": { "$value": "{brand.ink}" }
  }
}`;
const examplePairs = [
  { foreground: 'text.link', background: 'brand.paper', level: 'AA', usage: 'normal' },
  { foreground: 'brand.paper', background: 'brand.blue', level: 'AA', usage: 'normal' },
  { foreground: 'text.body', background: 'brand.ice', level: 'AAA', usage: 'normal' }
];
let report;
let previous;

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function stale() {
  report = null;
  for (const button of downloads) button.disabled = true;
  get('checks').replaceChildren();
  get('findings').replaceChildren();
  get('export-note').textContent = '';
  get('undo').hidden = true;
  source.removeAttribute('aria-invalid');
  pairs.removeAttribute('aria-invalid');
  statusText.textContent = 'Source changed. Run the audit to refresh results.';
}

function snapshot() {
  previous = [source.value, pairs.value];
}

function renderPair(check, colors, config) {
  const { foreground, background, level, usage, min, status, ratio, suggestion, index } = check;
  const row = element('article', undefined, 'pair');
  const sample = element('div', undefined, 'swatch');
  if (status !== 'blocked') {
    // The specimen intentionally reproduces even unreadable combinations.
    // Give the graphic a text equivalent and keep the actual result outside it.
    const graphic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    graphic.setAttribute('viewBox', '0 0 84 58');
    graphic.setAttribute('role', 'img');
    graphic.setAttribute('aria-label', 'Color sample. ' + colors.get(foreground) + ' on ' + colors.get(background));
    const glyphs = document.createElementNS(graphic.namespaceURI, 'path');
    glyphs.setAttribute('fill', 'currentColor');
    glyphs.setAttribute('fill-rule', 'evenodd');
    glyphs.setAttribute('d', [
      'M1 50v-3l5-1L21 7h7l15 39 5 1v3H26v-3l6-1-4-11H14l-4 11 6 1v3ZM15 32h12l-6-16Z',
      'M50 27c0-6 7-10 15-10 9 0 14 4 14 13v13q0 5 4 3v3q-9 5-13-2c-9 8-22 5-22-4 0-8 7-11 21-12v-3q0-9-6-8-4 0-5 3c4 8-8 10-8 4ZM69 34q-11 1-11 8c0 6 7 7 11 2Z'
    ].join(' '));
    graphic.append(glyphs);
    sample.append(graphic);
    sample.style.color = colors.get(foreground);
    sample.style.backgroundColor = colors.get(background);
  }
  const body = element('div');
  const line = element('div', undefined, 'pair-title');
  line.append(element('strong', formatRatio(ratio)),
    element('span', { pass: 'Pass', fail: 'Fail', blocked: 'Blocked' }[status], 'badge ' + status));
  body.append(line, element('h3', foreground + ' on ' + background),
    element('p', level + ' · ' + usage + ' text · minimum ' + min + ':1'));
  if (suggestion) {
    const change = element('button', 'Try ' + suggestion.foreground + ' · ' + formatRatio(suggestion.ratio), 'link');
    change.addEventListener('click', () => {
      snapshot();
      config[index].foreground = suggestion.foreground;
      pairs.value = JSON.stringify(config, null, 2);
      run('Updated pair ' + (index + 1) + '. Tokens unchanged. ');
    });
    body.append(change);
  }
  row.append(sample, body);
  get('checks').append(row);
}

function run(prefix = '', focus = true) {
  stale();
  let input = source;
  let tokens, config;
  try {
    tokens = JSON.parse(input.value);
    input = pairs;
    config = JSON.parse(input.value);
  } catch (error) {
    if (input === pairs) get('pair-panel').open = true;
    input.setAttribute('aria-invalid', 'true');
    statusText.textContent = 'Invalid ' + input.id + ' JSON. ' + error.message;
    input.focus();
    return;
  }
  report = audit(tokens, config);
  const { summary, checks, issues } = report;
  statusText.textContent = prefix + `${summary.resolved}/${summary.total} tokens resolved · ${summary.passed}/${checks.length} pairs passed · ${issues.length} issue${issues.length === 1 ? '' : 's'}`;
  const findings = get('findings');
  for (const issue of issues) {
    if (issue.code === 'CONTRAST') continue; // The corresponding specimen shows the failure.
    findings.append(element('strong', issue.code + ' · ' + issue.path), element('p', issue.message));
  }
  if (!checks.length) findings.append(element('p', 'No valid pairs. Add contrast pairs to check text.'));
  const colors = new Map(report.tokens.map(t => [t.path, t.css]));
  for (const check of checks) renderPair(check, colors, config);
  get('json').disabled = get('html').disabled = false;
  get('css').disabled = !report.ok;
  get('export-note').textContent = report.ok ? 'CSS includes resolved token values.' : 'Resolve all issues to enable CSS export.';
  get('undo').hidden = !prefix;
  if (focus) get('results').focus();
}

function reset(initial = false) {
  if (!initial) snapshot();
  source.value = example;
  pairs.value = JSON.stringify(examplePairs, null, 2);
  run(initial ? '' : 'Example restored. ', !initial);
}

source.addEventListener('input', stale);
pairs.addEventListener('input', stale);
get('run').addEventListener('click', () => run());
get('reset').addEventListener('click', () => reset());
get('undo').addEventListener('click', () => {
  [source.value, pairs.value] = previous;
  run();
});

for (const button of downloads) {
  button.addEventListener('click', () => {
    const ext = button.id;
    const content = ext === 'json' ? JSON.stringify(report, null, 2) + '\n'
      : ext === 'html' ? toHTML(report) : toCSS(report);
    const url = URL.createObjectURL(new Blob([content], {
      type: ext === 'json' ? 'application/json' : 'text/' + ext
    }));
    const a = element('a');
    a.href = url;
    a.download = (ext === 'css' ? 'tokens.' : 'report.') + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
}
reset(true);
