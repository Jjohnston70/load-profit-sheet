'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../apps-script/loadcalc.js');

const base = {
  load_id: 'T-1', date: '2026-11-02', origin: 'Pueblo, CO', destination: 'Amarillo, TX',
  rate: 1450, loaded_miles: 312, deadhead_miles: 40, fuel_price: 3.89, other_costs: 0
};
const settings = { mpg: 6.5, factoring_pct: 3, fixed_cost_per_mile: 0.95, min_net_per_mile: 0.5 };

test('net profit matches a hand calculation, deadhead included', () => {
  const r = calc.calculateLoad(base, settings);
  assert.equal(r.total_miles, 352);
  assert.equal(r.fuel_gallons, 54.15);
  assert.equal(r.fuel_cost, 210.66);   // 352 / 6.5 * 3.89
  assert.equal(r.factoring_fee, 43.5); // 3% of 1450
  assert.equal(r.fixed_cost, 334.4);   // 352 * 0.95
  assert.equal(r.net_profit, 861.44);
  assert.equal(r.net_per_total_mile, 2.45);
  assert.equal(r.rate_per_loaded_mile, 4.65);
  assert.equal(r.deadhead_pct, 11.36);
  assert.equal(r.verdict, 'OK');
});

test('more deadhead lowers net by its fuel and fixed cost', () => {
  const a = calc.calculateLoad(base, settings);
  const b = calc.calculateLoad({ ...base, deadhead_miles: 140 }, settings);
  // 100 extra miles: fuel 100/6.5*3.89 = 59.85, fixed 95.00
  assert.equal(calc.round2(a.net_profit - b.net_profit), 154.84);
});

test('flags loads below target and loads that lose money', () => {
  const below = calc.calculateLoad({ ...base, rate: 640, loaded_miles: 206, deadhead_miles: 180, fuel_price: 3.65 }, settings);
  assert.equal(below.verdict, 'BELOW TARGET');
  const loss = calc.calculateLoad({ ...base, rate: 900, loaded_miles: 415, deadhead_miles: 210, fuel_price: 3.95 }, settings);
  assert.equal(loss.verdict, 'LOSS');
  assert.ok(loss.net_profit < 0);
});

test('accepts sheet-style strings with dollar signs and commas', () => {
  const r = calc.calculateLoad({ ...base, rate: '$1,450.00', fuel_price: '$3.89', deadhead_miles: '', other_costs: '' }, settings);
  assert.equal(r.total_miles, 312);
  assert.equal(r.factoring_fee, 43.5);
});

test('uses defaults when settings are blank', () => {
  const r = calc.calculateLoad(base, {});
  assert.equal(r.factoring_fee, calc.round2(1450 * calc.DEFAULT_SETTINGS.factoring_pct / 100));
});

test('rejects bad input with a readable message', () => {
  assert.throws(() => calc.calculateLoad({ ...base, rate: '' }, settings), /Missing value for rate/);
  assert.throws(() => calc.calculateLoad({ ...base, loaded_miles: 0 }, settings), /loaded_miles/);
  assert.throws(() => calc.calculateLoad({ ...base, fuel_price: 'abc' }, settings), /Not a number/);
  assert.throws(() => calc.calculateLoad({ ...base, deadhead_miles: -5 }, settings), /Negative/);
  assert.throws(() => calc.calculateLoad(base, { mpg: 0 }), /mpg/);
});

test('summary totals revenue, net and flagged loads', () => {
  const loads = [base, { ...base, load_id: 'T-2', rate: 900, loaded_miles: 415, deadhead_miles: 210, fuel_price: 3.95 }];
  const results = loads.map(load => ({ load, result: calc.calculateLoad(load, settings) }));
  const t = calc.summarize(results);
  assert.equal(t.loads, 2);
  assert.equal(t.revenue, 2350);
  assert.equal(t.net_profit, calc.round2(results[0].result.net_profit + results[1].result.net_profit));
  assert.equal(t.flagged, 1);
});

test('CPA rows: income positive, expenses negative, tolls only when present', () => {
  const withTolls = { ...base, load_id: 'T-2', other_costs: 25 };
  const results = [base, withTolls].map(load => ({ load, result: calc.calculateLoad(load, settings) }));
  const rows = calc.buildCpaRows(results);
  assert.deepEqual(rows[0], ['Date', 'Load ID', 'Account', 'Description', 'Amount']);
  assert.equal(rows.length, 1 + 3 + 4);
  assert.deepEqual(rows[1].slice(2, 3).concat(rows[1][4]), ['Freight Revenue', '1450.00']);
  assert.equal(rows[2][4], '-210.66');
  assert.equal(rows[7][2], 'Tolls and Lumper');
  assert.equal(rows[7][4], '-25.00');
});

test('CSV output quotes commas and neutralises formula text', () => {
  assert.equal(calc.csvEscape('Pueblo, CO'), '"Pueblo, CO"');
  assert.equal(calc.csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(calc.csvEscape('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(calc.csvEscape('-210.66'), '-210.66');
  assert.equal(calc.toCsv([['a', 'b'], ['1', '2']]), 'a,b\r\n1,2\r\n');
});
