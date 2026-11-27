/**
 * Google Sheets wiring. Uses the functions in loadcalc.js (same Apps Script project).
 * Sheets: "Loads" (one row per load, columns A to I as LOAD_COLUMNS),
 * "Settings" (column A name, column B value) and "CPA Export" (built on demand).
 * Needs only this spreadsheet and its menu: no Drive access, so the consent
 * screen stays narrow. The CPA file is the CPA Export tab, downloaded as CSV.
 */

var LOADS_SHEET = 'Loads';
var SETTINGS_SHEET = 'Settings';
var CPA_SHEET = 'CPA Export';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Load Profit')
    .addItem('Set up sheets', 'setupSheets')
    .addItem('Recalculate all loads', 'recalculate')
    .addItem('Build CPA export tab', 'buildCpaExport')
    .addToUi();
}

/** Recalculate as soon as a load row is typed or changed. */
function onEdit(e) {
  if (e && e.range && e.range.getSheet().getName() === LOADS_SHEET && e.range.getRow() > 1) {
    recalculate();
  }
}

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var loads = ss.getSheetByName(LOADS_SHEET) || ss.insertSheet(LOADS_SHEET);
  loads.getRange(1, 1, 1, LOAD_COLUMNS.length + RESULT_COLUMNS.length)
    .setValues([LOAD_COLUMNS.concat(RESULT_COLUMNS)]);
  var settings = ss.getSheetByName(SETTINGS_SHEET) || ss.insertSheet(SETTINGS_SHEET);
  if (settings.getLastRow() === 0) {
    var rows = [];
    for (var k in DEFAULT_SETTINGS) rows.push([k, DEFAULT_SETTINGS[k]]);
    settings.getRange(1, 1, rows.length, 2).setValues(rows);
  }
}

function readSettings(ss) {
  var sheet = ss.getSheetByName(SETTINGS_SHEET);
  var out = {};
  if (!sheet || sheet.getLastRow() === 0) return out;
  var values = sheet.getRange(1, 1, sheet.getLastRow(), 2).getValues();
  for (var i = 0; i < values.length; i++) {
    if (values[i][0] !== '') out[String(values[i][0]).trim()] = values[i][1];
  }
  return out;
}

/** Returns [{load, result, error}] for every non-blank load row. */
function readAndCalculate(ss) {
  var sheet = ss.getSheetByName(LOADS_SHEET);
  if (!sheet) throw new Error('No "' + LOADS_SHEET + '" sheet yet. Run Load Profit > Set up sheets first.');
  var settings = readSettings(ss);
  // Sheet dates are midnight in the spreadsheet's own time zone, so format them there.
  var tz = ss.getSpreadsheetTimeZone();
  var last = sheet.getLastRow();
  if (last < 2) return { sheet: sheet, rows: [] };
  var values = sheet.getRange(2, 1, last - 1, LOAD_COLUMNS.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var load = {};
    var blank = true;
    for (var c = 0; c < LOAD_COLUMNS.length; c++) {
      load[LOAD_COLUMNS[c]] = values[i][c];
      if (values[i][c] !== '') blank = false;
    }
    if (blank) { rows.push(null); continue; }
    if (load.date instanceof Date) load.date = Utilities.formatDate(load.date, tz, 'yyyy-MM-dd');
    try {
      rows.push({ load: load, result: calculateLoad(load, settings) });
    } catch (err) {
      rows.push({ load: load, error: err.message });
    }
  }
  return { sheet: sheet, rows: rows };
}

function recalculate() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = readAndCalculate(ss);
  if (!data.rows.length) return;
  var out = data.rows.map(function (r) {
    return RESULT_COLUMNS.map(function (col) {
      if (!r) return '';
      if (r.error) return col === 'verdict' ? 'ERROR: ' + r.error : '';
      return r.result[col];
    });
  });
  data.sheet.getRange(2, LOAD_COLUMNS.length + 1, out.length, RESULT_COLUMNS.length).setValues(out);
}

/** Text that would start a formula is prefixed so the sheet shows it and never runs it. */
function textCell(value) {
  var s = value === null || value === undefined ? '' : String(value);
  return /^[=+\-@]/.test(s) && isNaN(Number(s)) ? "'" + s : s;
}

/**
 * Fills the "CPA Export" tab with the CPA ledger for every valid load, as plain
 * text so dates and amounts download exactly as written (2026-11-02, 1450.00).
 * Download it with File > Download > Comma-separated values while the tab is open.
 */
function buildCpaExport() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = readAndCalculate(ss);
  var good = data.rows.filter(function (r) { return r && !r.error; });
  var rows = buildCpaRows(good).map(function (row) { return row.map(textCell); });
  var sheet = ss.getSheetByName(CPA_SHEET) || ss.insertSheet(CPA_SHEET);
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
  SpreadsheetApp.getUi().alert('CPA Export tab updated with ' + good.length + ' loads. ' +
    'Open that tab, then File > Download > Comma-separated values (.csv).');
  return rows.length - 1;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { readAndCalculate: readAndCalculate, recalculate: recalculate, buildCpaExport: buildCpaExport, textCell: textCell };
}
