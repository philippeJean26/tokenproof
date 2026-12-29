'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { audit, toCSS, toHTML, formatRatio } = require('..');
const sample = require('../examples/tokens.json');
const pairs = require('../examples/pairs.json');
const broken = require('../examples/broken.json');

const token = ($type, $value) => ({ $type, $value });
const ref = path => ({ $value: '{' + path + '}' });
const codes = report => report.issues.map(i => i.code);
const normal = { foreground: 'fg', background: 'bg' };
const colors = (fg, bg, other = {}) => ({ $type: 'color', fg: { $value: fg }, bg: { $value: bg }, ...other });
const check = (fg, bg, extra) => audit(colors(fg, bg), [{ ...normal, ...extra }]).checks[0];
const srgb = (components, alpha = 1) => ({ colorSpace: 'srgb', components, alpha });

test('example resolves inherited types, explicit roots and aliases without mutating input', () => {
  const original = structuredClone(sample);
  const result = audit(sample, pairs);
  assert.equal(result.ok, true);
  assert.deepEqual(result.summary, { total: 10, resolved: 10, passed: 3 });
  assert.deepEqual(sample, original);
  assert.match(toCSS(result), /--gap-inline: 8px;/);
  assert.match(toCSS(result), /--fade: 150ms;/);
  assert.match(toCSS(result), /--text-link: color\(srgb 0.19 0.29 0.9\);/);
});

test('broken example distinguishes blocked pairs from measured failures', () => {
  const result = audit(broken, pairs);
  assert.deepEqual(codes(result), ['CYCLE', 'MISSING', 'PAIR_COLOR', 'CONTRAST']);
  assert.deepEqual(result.checks.map(c => c.status), ['blocked', 'fail', 'pass']);
  assert.equal(result.checks[0].ratio, null);
  assert.throws(() => toCSS(result), /Resolve/);
});

test('a group cannot stand in for its $root token', () => {
  const result = audit({ a: { $root: token('number', 10) }, b: ref('a') });
  assert.deepEqual(codes(result), ['MISSING']);
});

test('cycle diagnostics exclude the incoming tail and do not repeat', () => {
  const result = audit({ a: ref('b'), b: ref('c'), c: ref('b'), d: ref('c'), ok: token('number', 0) });
  assert.deepEqual(codes(result), ['CYCLE']);
  assert.match(result.issues[0].message, /b → c → b/);
  assert.equal(result.summary.resolved, 1);
});

test('self references are cycles', () => assert.deepEqual(codes(audit({ x: ref('x') })), ['CYCLE']));

test('long chains do not depend on the JavaScript recursion limit', () => {
  const input = {};
  for (let i = 0; i < 12000; i++) input['p' + i] = ref('p' + (i + 1));
  input.p12000 = token('number', 12);
  const result = audit(input);
  assert.equal(result.summary.resolved, 12001);
  assert.equal(result.ok, true);
});

test('bounds nested groups', () => {
  let node = token('number', 1);
  for (let i = 0; i < 65; i++) node = { child: node };
  assert.ok(codes(audit(node)).includes('DEPTH'));
});

test('one invalid typed alias blocks dependents while the target still resolves', () => {
  const result = audit({ a: ref('b'), b: token('color', '{c}'), c: token('number', 1) });
  assert.deepEqual(codes(result), ['TYPE_MISMATCH']);
  assert.deepEqual(result.tokens.map(t => t.path), ['c']);
});

test('rejects interpolations, partial aliases and empty path segments', () => {
  for (const value of ['{x}rem', '{x', '{}', '{{x}}', '{a..b}', '{a.}']) {
    assert.ok(codes(audit({ a: { $value: value } })).includes('REFERENCE'), value);
  }
});

test('rejects empty, primitive, mixed and unsupported structures', () => {
  for (const value of [null, [], 4, {}, { a: false }, token('number', 2),
    { x: { ...token('number', 1), y: ref('x') } }, { $root: {} },
    { $extends: '{x}', a: token('number', 0) }, { x: { $ref: '#/y' } }]) {
    assert.equal(audit(value).ok, false);
  }
});

test('rejects missing and unknown literal types', () => {
  for (const x of [{ $value: 1 }, token('float', 1), token(null, 1)]) {
    assert.deepEqual(codes(audit({ x })), ['TYPE']);
  }
});

test('invalid names cannot inject dotted or reserved paths', () => {
  for (const key of ['', '  ', 'x.y', '{x}', '$unknown']) {
    assert.equal(audit({ [key]: token('number', 1) }).ok, false);
  }
});

test('metadata stays out of the graph', () => {
  const result = audit({ $extensions: { bogus: ref('missing') }, x: { ...token('number', 1), $deprecated: true } });
  assert.equal(result.ok, true);
  assert.equal(result.tokens.length, 1);
});

test('prototype-like keys remain plain token paths', () => {
  const result = audit(JSON.parse('{"__proto__":{"$value":2,"$type":"number"},"constructor":{"$value":"{__proto__}"}}'));
  assert.equal(result.ok, true);
  assert.equal(result.tokens[1].css, '2');
});

test('invalid scalar and dimension values cannot enter CSS', () => {
  for (const x of [token('number', Infinity), token('number', '1'), token('dimension', '1px'),
    token('duration', { value: 3, unit: 'px' }), token('dimension', { value: 3, unit: 'px;}' })]) {
    assert.deepEqual(codes(audit({ x })), ['VALUE']);
  }
});

test('normalization collisions and empty CSS names block export', () => {
  const x = token('number', 1);
  assert.deepEqual(codes(audit({ 'A-b': x, a: { b: x } })), ['CSS_COLLISION']);
  assert.deepEqual(codes(audit({ '🎨': x })), ['CSS_NAME']);
});

test('CSS order is stable across input order and punctuation is safe', () => {
  const a = token('number', -1);
  const z = token('dimension', { value: 1.25, unit: 'rem' });
  const expected = ':root {\n  --a: -1;\n  --z-x: 1.25rem;\n}\n';
  assert.equal(toCSS(audit({ a, 'z; !x': z })), expected);
  assert.equal(toCSS(audit({ 'z; !x': z, a })), expected);
});

test('HTML escapes untrusted names and findings, including quotes', () => {
  const name = '<script>alert("oops")</script>';
  const html = toHTML(audit({ [name]: token('number', 1), bad: ref('<img>') }));
  assert.doesNotMatch(html, /<script|<img|<\/script>/i);
  assert.match(html, /&lt;script&gt;alert\(&quot;oops&quot;\)/);
  assert.match(html, /&lt;img&gt;/);
  assert.match(html, /scope="row"/);
  assert.match(html, /No valid pairs/);
});

test('opaque sRGB endpoints, equality and reference red', () => {
  assert.equal(check('#000', '#fff').ratio, 21);
  assert.equal(check('#fff', '#000').ratio, 21);
  assert.equal(check('#ABC', '#aabbcc').ratio, 1);
  assert.ok(Math.abs(check('#f00', '#fff').ratio - 3.99847677) < 1e-7);
});

test('alpha compositing supports 4 and 8 digit hex and DTCG objects', () => {
  assert.equal(check('#0000', '#fff').ratio, 1);
  assert.equal(check('#0008', '#fff').ratio, check('#00000088', '#fff').ratio);
  assert.ok(Math.abs(check(srgb([0, 0, 0], 0.5), '#fff').ratio - 3.976653) < 1e-6);
});

test('transparent background blocks measurement', () => {
  const result = audit(colors('#111', '#fffffffe'), [normal]);
  assert.deepEqual(codes(result), ['BACKGROUND']);
  assert.equal(result.checks[0].status, 'blocked');
});

test('out-of-range, partial, malformed and unsupported colors fail closed', () => {
  for (const fg of [srgb([0, 0]), srgb([0, 0, 2]), srgb([0, 0, 0], null), srgb([0, 0, 0], -1),
    srgb([0, 0, 'none']), { ...srgb([1, 1, 1]), colorSpace: 'display-p3' }, '#00000', '#ggg', '#fff;']) {
    assert.deepEqual(codes(audit(colors(fg, '#fff'))), ['VALUE']);
  }
});

test('contrast decisions use unrounded ratios just below 4.5', () => {
  const gray = 1.055 * (1.05 / 4.49999 - 0.05) ** (1 / 2.4) - 0.055;
  const result = check(srgb([gray, gray, gray]), '#fff');
  assert.equal(result.ratio.toFixed(2), '4.50');
  assert.equal(result.status, 'fail');
  assert.equal(formatRatio(result.ratio), '4.49:1');
});

test('all four text thresholds', () => {
  for (const [level, usage, min, status] of [
    ['AA', 'normal', 4.5, 'fail'], ['AA', 'large', 3, 'pass'],
    ['AAA', 'normal', 7, 'fail'], ['AAA', 'large', 4.5, 'fail']
  ]) {
    const result = check('#777', '#fff', { level, usage });
    assert.equal(result.min, min);
    assert.equal(result.status, status);
  }
});

test('suggestions use the closest passing opaque foreground then lexical order', () => {
  const input = colors('#aaa', '#fff', {
    black: { $value: '#000' }, dark: { $value: '#767676' },
    alias: ref('dark'), transparent: { $value: '#7777' }
  });
  assert.equal(audit(input, [normal]).checks[0].suggestion.foreground, 'alias');
  assert.equal(check('#777', '#fff').suggestion, null);
});

test('unknown config keys, wrong levels and malformed paths never default silently', () => {
  for (const config of [null, {}, [null], [{}], [{ ...normal, level: 'A' }],
    [{ ...normal, usage: 'body' }], [{ ...normal, levle: 'AAA' }], [{ ...normal, foreground: '{fg}' }]]) {
    assert.deepEqual(codes(audit(colors('#000', '#fff'), config)), ['CONFIG']);
  }
});

test('non-color pair members are blocked', () => {
  assert.deepEqual(codes(audit({ fg: token('number', 1), bg: token('color', '#fff') }, [normal])), ['PAIR_COLOR']);
});
