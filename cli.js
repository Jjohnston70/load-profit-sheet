#!/usr/bin/env node
// Run the same math as the Google Sheet on a CSV of loads, without Google.
// Usage: node cli.js samples/loads.csv [--settings samples/settings.csv] [--cpa out.csv]
'use strict';
const fs = require('fs');
const calc = require('./apps-script/loadcalc.js');

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim() !== ''));
}

function readLoads(file) {
  const [header, ...body] = parseCsv(fs.readFileSync(file, 'utf8'));
  const keys = header.map(h => h.trim());
  for (const col of calc.LOAD_COLUMNS) {
    if (!keys.includes(col)) throw new Error(`${file} is missing column ${col}`);
  }
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}

function readSettings(file) {
  if (!file) return {};
  return Object.fromEntries(parseCsv(fs.readFileSync(file, 'utf8'))
    .filter(r => r[0] && r[0].trim() !== 'setting')
    .map(r => [r[0].trim(), (r[1] || '').trim()]));
}

function run(argv) {
  const args = argv.slice();
  const opt = name => {
    const i = args.indexOf(name);
    if (i === -1) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const settingsFile = opt('--settings');
  const cpaFile = opt('--cpa');
  if (args.length !== 1) throw new Error('Usage: node cli.js <loads.csv> [--settings file] [--cpa out.csv]');

  const settings = readSettings(settingsFile);
  const results = [];
  const lines = [];
  for (const load of readLoads(args[0])) {
    try {
      const result = calc.calculateLoad(load, settings);
      results.push({ load, result });
      lines.push([load.load_id, `${load.origin} to ${load.destination}`, result.total_miles,
        `${result.deadhead_pct}%`, result.fuel_cost.toFixed(2), result.factoring_fee.toFixed(2),
        result.net_profit.toFixed(2), result.net_per_total_mile.toFixed(2), result.verdict]);
    } catch (err) {
      lines.push([load.load_id, `${load.origin} to ${load.destination}`, '', '', '', '', '', '', `ERROR: ${err.message}`]);
    }
  }
  const head = ['Load', 'Lane', 'Miles', 'Deadhead', 'Fuel', 'Factoring', 'Net', 'Net/mi', 'Verdict'];
  const table = [head, ...lines];
  const widths = head.map((_, c) => Math.max(...table.map(r => String(r[c]).length)));
  let out = table.map(r => r.map((v, c) => String(v).padEnd(widths[c])).join('  ').trimEnd()).join('\n');
  const t = calc.summarize(results);
  out += `\n\nTotal: ${t.loads} loads, ${t.total_miles} miles, revenue ${t.revenue.toFixed(2)}, ` +
    `net ${t.net_profit.toFixed(2)} (${t.net_per_total_mile.toFixed(2)} per mile), ${t.flagged} flagged\n`;
  if (cpaFile) {
    fs.writeFileSync(cpaFile, calc.toCsv(calc.buildCpaRows(results)));
    out += `CPA export written to ${cpaFile}\n`;
  }
  return out;
}

if (require.main === module) {
  try {
    process.stdout.write(run(process.argv.slice(2)));
  } catch (err) {
    process.stderr.write(err.message + '\n');
    process.exit(1);
  }
}

module.exports = { parseCsv, readLoads, readSettings, run };
