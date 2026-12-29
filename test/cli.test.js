'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { audit, toCSS, toHTML } = require('..');

const root = join(__dirname, '..');
const sample = 'examples/tokens.json';
const pairs = ['--pairs', 'examples/pairs.json'];
const run = (args, input) => spawnSync(process.execPath, ['bin/tokenproof.js', ...args], {
  cwd: root, input, encoding: 'utf8', timeout: 10000
});
function folder(t) {
  const base = fs.mkdtempSync(join(tmpdir(), 'tokenproof-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return join(base, 'results');
}

test('help returns usage and a zero status', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage/);
});

test('valid stdout is machine-readable JSON identical to engine output', () => {
  const result = run([sample, ...pairs]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), audit(require('../examples/tokens.json'), require('../examples/pairs.json')));
});

test('supports stdin for either file and strips a BOM', () => {
  const tokens = '\uFEFF{"a":{"$type":"number","$value":3}}';
  assert.equal(run(['-'], tokens).status, 0);
  assert.equal(run([sample, '--pairs', '-'], '[]').status, 0);
});

test('audit failure returns JSON and exit 1', () => {
  const result = run(['examples/broken.json', ...pairs]);
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).issues.length, 4);
});

test('invalid JSON, missing files and arguments exit 2 without stdout', () => {
  for (const args of [[], ['-'], [sample, '--pairs'], ['missing.json'], ['-', '--pairs', '-'],
    [sample, ...pairs, ...pairs], [sample, '--bad', 'flag']]) {
    const result = run(args, '{');
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /TokenProof/);
  }
});

test('clean output folder contains matching report, HTML and CSS', t => {
  const out = folder(t);
  const result = run([sample, '--out', out, ...pairs]);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  const read = name => fs.readFileSync(join(out, name), 'utf8');
  const report = JSON.parse(read('report.json'));
  assert.equal(read('report.html'), toHTML(report));
  assert.equal(read('tokens.css'), toCSS(report));
});

test('failing output folder has both reports and no CSS', t => {
  const out = folder(t);
  assert.equal(run(['examples/broken.json', ...pairs, '--out', out]).status, 1);
  assert.deepEqual(fs.readdirSync(out).sort(), ['report.html', 'report.json']);
});

test('existing outputs are never overwritten', t => {
  const out = folder(t);
  fs.mkdirSync(out);
  const target = join(out, 'report.json');
  fs.writeFileSync(target, 'keep');
  assert.equal(run([sample, '--out', out]).status, 2);
  assert.equal(fs.readFileSync(target, 'utf8'), 'keep');
});
