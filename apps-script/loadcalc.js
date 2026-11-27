/**
 * Per-load net profit math for a small trucking operation.
 * Plain functions so the same file runs in Google Apps Script (global scope)
 * and in Node for tests (module.exports at the bottom).
 */

var LOAD_COLUMNS = [
  'load_id', 'date', 'origin', 'destination', 'rate',
  'loaded_miles', 'deadhead_miles', 'fuel_price', 'other_costs'
];

var RESULT_COLUMNS = [
  'total_miles', 'deadhead_pct', 'fuel_gallons', 'fuel_cost', 'factoring_fee',
  'fixed_cost', 'net_profit', 'net_per_total_mile', 'rate_per_loaded_mile', 'verdict'
];

var DEFAULT_SETTINGS = {
  mpg: 6.5,                 // truck fuel economy
  factoring_pct: 3,         // percent of the rate kept by the factor
  fixed_cost_per_mile: 0.95, // insurance, truck note, maintenance reserve
  min_net_per_mile: 0.50    // flag loads that net less than this per total mile
};

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toNumber(value, field) {
  if (value === '' || value === null || value === undefined) {
    if (field === 'other_costs' || field === 'deadhead_miles') return 0;
    throw new Error('Missing value for ' + field);
  }
  var n = typeof value === 'number' ? value : Number(String(value).replace(/[$,\s]/g, ''));
  if (!isFinite(n)) throw new Error('Not a number for ' + field + ': ' + value);
  if (n < 0) throw new Error('Negative value for ' + field + ': ' + value);
  return n;
}

function mergeSettings(settings) {
  var s = {};
  for (var k in DEFAULT_SETTINGS) s[k] = DEFAULT_SETTINGS[k];
  if (settings) {
    for (var key in settings) {
      if (settings[key] !== '' && settings[key] !== undefined && settings[key] !== null) {
        s[key] = toNumber(settings[key], key);
      }
    }
  }
  if (s.mpg <= 0) throw new Error('mpg must be greater than zero');
  if (s.factoring_pct > 100) throw new Error('factoring_pct must be 0 to 100');
  return s;
}

/**
 * Calculate one load. `load` uses LOAD_COLUMNS keys.
 * Deadhead miles burn fuel and fixed cost but earn nothing, so they are in the cost side.
 */
function calculateLoad(load, settings) {
  var s = mergeSettings(settings);
  var rate = toNumber(load.rate, 'rate');
  var loaded = toNumber(load.loaded_miles, 'loaded_miles');
  var deadhead = toNumber(load.deadhead_miles, 'deadhead_miles');
  var fuelPrice = toNumber(load.fuel_price, 'fuel_price');
  var other = toNumber(load.other_costs, 'other_costs');
  if (loaded <= 0) throw new Error('loaded_miles must be greater than zero');

  var totalMiles = loaded + deadhead;
  var gallons = totalMiles / s.mpg;
  var fuelCost = round2(gallons * fuelPrice);
  var factoringFee = round2(rate * s.factoring_pct / 100);
  var fixedCost = round2(totalMiles * s.fixed_cost_per_mile);
  var net = round2(rate - fuelCost - factoringFee - fixedCost - round2(other));
  var netPerMile = round2(net / totalMiles);

  var verdict = 'OK';
  if (net < 0) verdict = 'LOSS';
  else if (netPerMile < s.min_net_per_mile) verdict = 'BELOW TARGET';

  return {
    total_miles: totalMiles,
    deadhead_pct: round2(deadhead / totalMiles * 100),
    fuel_gallons: round2(gallons),
    fuel_cost: fuelCost,
    factoring_fee: factoringFee,
    fixed_cost: fixedCost,
    net_profit: net,
    net_per_total_mile: netPerMile,
    rate_per_loaded_mile: round2(rate / loaded),
    verdict: verdict
  };
}

/** Totals across many loads, so the owner sees the week and not only one load. */
function summarize(results) {
  var t = { loads: 0, total_miles: 0, revenue: 0, net_profit: 0, flagged: 0 };
  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    t.loads += 1;
    t.total_miles += r.result.total_miles;
    t.revenue = round2(t.revenue + toNumber(r.load.rate, 'rate'));
    t.net_profit = round2(t.net_profit + r.result.net_profit);
    if (r.result.verdict !== 'OK') t.flagged += 1;
  }
  t.net_per_total_mile = t.total_miles ? round2(t.net_profit / t.total_miles) : 0;
  return t;
}

function csvEscape(value) {
  var s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; // keep spreadsheet formulas from running
  if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/**
 * CPA-ready ledger: one income line and one line per expense type per load,
 * so it imports into bookkeeping as plain transactions without re-keying.
 */
function buildCpaRows(results) {
  var rows = [['Date', 'Load ID', 'Account', 'Description', 'Amount']];
  for (var i = 0; i < results.length; i++) {
    var l = results[i].load;
    var r = results[i].result;
    var lane = l.origin + ' to ' + l.destination;
    rows.push([l.date, l.load_id, 'Freight Revenue', lane, toNumber(l.rate, 'rate').toFixed(2)]);
    rows.push([l.date, l.load_id, 'Fuel', lane + ' (' + r.total_miles + ' mi incl. deadhead)', (-r.fuel_cost).toFixed(2)]);
    rows.push([l.date, l.load_id, 'Factoring Fees', lane, (-r.factoring_fee).toFixed(2)]);
    var other = round2(toNumber(l.other_costs, 'other_costs'));
    if (other > 0) rows.push([l.date, l.load_id, 'Tolls and Lumper', lane, (-other).toFixed(2)]);
  }
  return rows;
}

function toCsv(rows) {
  return rows.map(function (row) { return row.map(csvEscape).join(','); }).join('\r\n') + '\r\n';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LOAD_COLUMNS: LOAD_COLUMNS,
    RESULT_COLUMNS: RESULT_COLUMNS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    calculateLoad: calculateLoad,
    mergeSettings: mergeSettings,
    summarize: summarize,
    buildCpaRows: buildCpaRows,
    toCsv: toCsv,
    csvEscape: csvEscape,
    round2: round2
  };
}
