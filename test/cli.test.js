'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cli = require('../cli.js');

const root = path.join(__dirname, '..');
const loads = path.join(root, 'samples', 'loads.csv');
const settings = path.join(root, 'samples', 'settings.csv');

test('parses quoted fields with commas', () => {
  assert.deepEqual(cli.parseCsv('a,b\n"x, y",2\n'), [['a', 'b'], ['x, y', '2']]);
});

test('sample run flags the deadhead-heavy load and the losing load', () => {
  const out = cli.run([loads, '--settings', settings]);
  assert.match(out, /L-1003 .*BELOW TARGET/);
  assert.match(out, /L-1005 .*-100\.56 .*LOSS/);
  assert.match(out, /Total: 5 loads, 2388 miles, revenue 6120\.00, net 2191\.03/);
  assert.match(out, /2 flagged/);
});

test('writes a CPA export identical to the checked-in example', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loadprofit-'));
  const outFile = path.join(dir, 'cpa.csv');
  cli.run([loads, '--settings', settings, '--cpa', outFile]);
  const expected = fs.readFileSync(path.join(root, 'samples', 'cpa-export-example.csv'), 'utf8');
  assert.equal(fs.readFileSync(outFile, 'utf8'), expected);
  fs.rmSync(dir, { recursive: true });
});

test('a bad row shows an error and does not stop the other loads', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loadprofit-'));
  const file = path.join(dir, 'loads.csv');
  fs.writeFileSync(file, fs.readFileSync(loads, 'utf8') + 'L-9,2026-11-10,A,B,,100,0,3.5,0\n');
  const out = cli.run([file]);
  assert.match(out, /L-9 .*ERROR: Missing value for rate/);
  assert.match(out, /Total: 5 loads/);
  fs.rmSync(dir, { recursive: true });
});

test('missing column is reported', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loadprofit-'));
  const file = path.join(dir, 'loads.csv');
  fs.writeFileSync(file, 'load_id,rate\nX,100\n');
  assert.throws(() => cli.run([file]), /missing column/);
  fs.rmSync(dir, { recursive: true });
});
