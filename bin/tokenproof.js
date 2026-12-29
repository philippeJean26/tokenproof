#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { join } = require('node:path');
const { audit, toCSS, toHTML } = require('../src');

const usage = `Usage: tokenproof TOKENS.json [--pairs PAIRS.json] [--out NEW_DIRECTORY]

Without --out, print the JSON report to stdout. Use - for one stdin input.
With --out, write report.json and report.html, plus tokens.css on success.
Exit codes: 0 clean, 1 audit issues, 2 usage, parse or I/O error.`;

function read(file) {
  const text = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Invalid JSON in ' + file + '. Check quotes, commas and brackets.');
  }
}

function run(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage);
    return 0;
  }
  const input = args.shift();
  const options = new Map();
  if (!input || (input !== '-' && input.startsWith('-'))) throw new Error(usage);
  while (args.length) {
    const key = args.shift();
    const value = args.shift();
    if (!['--out', '--pairs'].includes(key) || options.has(key)
        || !value || (value.startsWith('-') && !(key === '--pairs' && value === '-'))) {
      throw new Error(usage);
    }
    options.set(key, value);
  }
  const pairPath = options.get('--pairs');
  if (input === '-' && pairPath === '-') throw new Error('Only one input can use stdin.');
  const report = audit(read(input), pairPath ? read(pairPath) : []);
  const json = JSON.stringify(report, null, 2) + '\n';
  const out = options.get('--out');
  if (out) {
    // A fresh folder prevents clobbering input files or silently reusing stale CSS.
    fs.mkdirSync(out);
    fs.writeFileSync(join(out, 'report.json'), json, { flag: 'wx' });
    fs.writeFileSync(join(out, 'report.html'), toHTML(report), { flag: 'wx' });
    if (report.ok) fs.writeFileSync(join(out, 'tokens.css'), toCSS(report), { flag: 'wx' });
    console.error(`TokenProof · ${report.issues.length} issues · ${report.checks.length} pairs · ${out}`);
  } else {
    process.stdout.write(json);
  }
  return report.ok ? 0 : 1;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  console.error('TokenProof: ' + error.message);
  process.exitCode = 2;
}
