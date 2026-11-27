'use strict';
// Runs the Apps Script wiring (Code.js) against a small in-memory fake of
// SpreadsheetApp and Utilities. It checks the sheet logic, not Google itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const calc = require('../apps-script/loadcalc.js');

Object.assign(global, calc);

function fakeSheet(name, grid) {
  const sheet = {
    grid,
    format: null,
    getName: () => name,
    getLastRow: () => grid.length,
    clearContents() { grid.length = 0; },
    getRange(row, col, numRows, numCols) {
      const range = {
        getValues: () => Array.from({ length: numRows }, (_, r) =>
          Array.from({ length: numCols }, (_, c) => {
            const v = (grid[row - 1 + r] || [])[col - 1 + c];
            return v === undefined ? '' : v;
          })),
        setNumberFormat(f) { sheet.format = f; return range; },
        setValues(values) {
          values.forEach((vals, r) => vals.forEach((v, c) => {
            grid[row - 1 + r] = grid[row - 1 + r] || [];
            grid[row - 1 + r][col - 1 + c] = v;
          }));
          return range;
        }
      };
      return range;
    }
  };
  return sheet;
}

function install(loadRows, timeZone = 'America/Denver') {
  const sheets = {
    Settings: fakeSheet('Settings', [['mpg', 6.5], ['factoring_pct', 3], ['fixed_cost_per_mile', 0.95], ['min_net_per_mile', 0.5]])
  };
  if (loadRows) sheets.Loads = fakeSheet('Loads', [calc.LOAD_COLUMNS.concat(calc.RESULT_COLUMNS), ...loadRows]);
  const alerts = [];
  const ss = {
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = fakeSheet(n, [])),
    getSpreadsheetTimeZone: () => timeZone
  };
  global.SpreadsheetApp = { getActiveSpreadsheet: () => ss, getUi: () => ({ alert: m => alerts.push(m) }) };
  // Like Apps Script: format the instant in the zone it is given.
  global.Utilities = {
    formatDate: (d, tz) => new Intl.DateTimeFormat('en-CA',
      { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  };
  delete require.cache[require.resolve('../apps-script/Code.js')];
  return { sheets, ss, alerts, code: require('../apps-script/Code.js') };
}

// A date typed into a Denver sheet is midnight in Denver (07:00 UTC in November).
const row1 = ['L-1', new Date('2026-11-02T07:00:00Z'), 'Pueblo, CO', 'Amarillo, TX', 1450, 312, 40, 3.89, 0];
const rowBad = ['L-2', '2026-11-03', 'A', 'B', '', 200, 0, 3.7, 0];

test('recalculate writes results beside each load and marks bad rows', () => {
  const { sheets, code } = install([row1, new Array(9).fill(''), rowBad]);
  code.recalculate();
  const loads = sheets.Loads;
  const netCol = calc.LOAD_COLUMNS.length + calc.RESULT_COLUMNS.indexOf('net_profit');
  const verdictCol = calc.LOAD_COLUMNS.length + calc.RESULT_COLUMNS.indexOf('verdict');
  assert.equal(loads.grid[1][netCol], 861.44);
  assert.equal(loads.grid[1][verdictCol], 'OK');
  assert.equal(loads.grid[2][verdictCol], '');
  assert.match(loads.grid[3][verdictCol], /ERROR: Missing value for rate/);
});

test('CPA Export tab holds only valid loads as plain text, and a rebuild replaces it', () => {
  const { sheets, alerts, code } = install([row1, rowBad]);
  assert.equal(code.buildCpaExport(), 3);
  code.buildCpaExport();
  const cpa = sheets['CPA Export'];
  assert.ok(cpa, 'CPA Export tab created');
  assert.equal(cpa.format, '@');
  assert.equal(cpa.grid.length, 4);
  assert.deepEqual(cpa.grid[0], ['Date', 'Load ID', 'Account', 'Description', 'Amount']);
  assert.deepEqual(cpa.grid[1], ['2026-11-02', 'L-1', 'Freight Revenue', 'Pueblo, CO to Amarillo, TX', '1450.00']);
  assert.equal(cpa.grid[2][4], '-210.66');
  assert.match(alerts[0], /1 loads.*File > Download > Comma-separated values/);
});

test('formula-like text lands in the export tab as text, not a formula', () => {
  const evil = ['L-9', '2026-11-04', '=HYPERLINK("http://x")', 'Dallas, TX', 900, 300, 0, 3.7, 0];
  const { sheets, code } = install([evil]);
  code.buildCpaExport();
  assert.ok(sheets['CPA Export'].grid[1][3].startsWith("'="));
  assert.equal(code.textCell('-43.50'), '-43.50');
});

test('sheet dates are read in the spreadsheet time zone, not UTC', () => {
  // Midnight on Nov 2 in Tokyo is still Nov 1 in UTC.
  const tokyo = ['L-1', new Date('2026-11-01T15:00:00Z'), 'A', 'B', 1000, 300, 0, 3.7, 0];
  const { sheets, code } = install([tokyo], 'Asia/Tokyo');
  code.buildCpaExport();
  assert.equal(sheets['CPA Export'].grid[1][0], '2026-11-02');
});

test('menu actions before setup say what to do', () => {
  const { code } = install(null);
  assert.throws(() => code.recalculate(), /Set up sheets first/);
});

test('the Apps Script project needs no Drive access', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'appsscript.json'), 'utf8'));
  assert.ok(!manifest.oauthScopes.some(s => /auth\/drive/.test(s)), 'no Drive scope in the manifest');
  const code = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.js'), 'utf8');
  assert.ok(!/DriveApp|DocsList/.test(code), 'Code.js does not call DriveApp');
});
