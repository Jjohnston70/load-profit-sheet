<!-- TNDS-HEADER:BEGIN -->
<div align="center">
  <h1>Load Profit Sheet</h1>
  <h3>True net profit per load, deadhead included, before you accept it, and a CPA export without re-keying</h3>
  <img src="https://raw.githubusercontent.com/Jjohnston70/Jjohnston70/main/true-north-logo-layered-v3.png" alt="True North Data Strategies" width="240" />
  <br /><br />
  <a href="https://truenorthstrategyops.com"><img src="https://img.shields.io/badge/Built%20by-TNDS-1F6FEB?style=for-the-badge" alt="Built by TNDS" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0A8EA0?style=for-the-badge" alt="License MIT" /></a>
  <a href="#contact"><img src="https://img.shields.io/badge/Contact-TNDS-181717?style=for-the-badge" alt="Contact" /></a>
</div>
<!-- TNDS-HEADER:END -->

## What This Is

A small trucking owner sees the rate on a rate confirmation, but not what the load actually leaves in the bank once the empty miles to the pickup, the fuel for every mile, the factoring cut and the fixed cost of running the truck come out. Without that number, loads get accepted on gut feel, and the same figures get typed again later for the bookkeeper.

This tool takes one row per load, entered once from the rate confirmation, and works out total miles, deadhead share, fuel cost, factoring fee, fixed cost, net profit and net per total mile. It flags any load that loses money or nets less than your target per mile, and it exports a CPA-ready CSV with income and expense lines per load. It runs as Apps Script inside a Google Sheet, and the same math runs from the command line for a quick check.

## Quick Start

```bash
# Check the sample loads from the command line (Node 18 or newer, no installs)
node cli.js samples/loads.csv --settings samples/settings.csv --cpa cpa-export.csv

# Run the tests
./run_tests.sh

# In Google Sheets: Extensions > Apps Script, paste apps-script/loadcalc.js and
# apps-script/Code.js as two script files, save, reload the sheet, then use
# the "Load Profit" menu: Set up sheets, type a load, Build CPA export tab.
# Download that tab with File > Download > Comma-separated values (.csv).
```

## What It Does

| Step | What happens | Status |
|---|---|---|
| Set up sheets | Creates a Loads sheet with input and result columns and a Settings sheet with mpg, factoring percent, fixed cost per mile and target net per mile | Tested on sample data (against a fake spreadsheet in Node) |
| Enter a load | One row from the rate confirmation: lane, rate, loaded miles, deadhead miles, fuel price, tolls and lumper | Tested on sample data |
| Calculate | Total miles, deadhead percent, fuel gallons and cost, factoring fee, fixed cost, net profit, net per total mile, rate per loaded mile | Tested on sample data |
| Flag | Marks each load OK, BELOW TARGET or LOSS; bad rows show an error and do not stop the rest | Tested on sample data |
| Totals | Loads, miles, revenue, net and flagged count across all rows (command line) | Tested on sample data |
| CPA export | A CPA Export tab with Date, Load ID, Account, Description, Amount (revenue positive; fuel, factoring and tolls negative), downloaded as CSV; the command line writes the same CSV | Tested on sample data |
| Run inside real Google Sheets | Menu, onEdit recalculation and the CPA Export tab in a live sheet | Not run: no Google account in the build sandbox |

## How It Was Tested

| Test | Result |
|---|---|
| Net profit for one load matches a hand calculation (352 miles, fuel 210.66, factoring 43.50, fixed 334.40, net 861.44) | Pass |
| 100 extra deadhead miles cut net by exactly their fuel and fixed cost (154.84) | Pass |
| Deadhead-heavy load flagged BELOW TARGET, losing load flagged LOSS | Pass |
| Sheet-style values such as "$1,450.00" and blank deadhead are read correctly | Pass |
| Blank settings fall back to defaults | Pass |
| Missing rate, zero miles, text in a number field, negative miles and zero mpg give readable errors | Pass |
| Totals across loads add up | Pass |
| CPA rows: revenue positive, expenses negative, tolls line only when present | Pass |
| CSV quoting of commas and quotes, formula text neutralised | Pass |
| Command line on the five sample loads gives the expected totals and flags | Pass |
| Command line CPA export matches the checked-in example byte for byte | Pass |
| A bad row shows an error and the other loads still calculate | Pass |
| Missing input column is reported | Pass |
| Apps Script recalculate writes results beside each load and marks bad rows (fake spreadsheet) | Pass |
| Apps Script CPA Export tab holds only valid loads, as plain text, and a rebuild replaces it (fake spreadsheet) | Pass |
| Formula-like text lands in the CPA Export tab as text, not a formula | Pass |
| Sheet dates are read in the spreadsheet's own time zone, not UTC | Pass |
| Menu actions before setup give a clear message | Pass |
| The Apps Script project asks for no Drive access | Pass |

20 tests, all passing, run with `./run_tests.sh` (Node built-in test runner, no network).

## Limits

| Limit | What it means in practice |
|---|---|
| Miles are typed in, not looked up | Loaded and deadhead miles come from the rate confirmation or your own routing; there is no map or mileage service |
| One fuel price per load | Fuel cost is an estimate from miles, mpg and the price you enter, not from fuel card transactions |
| No bank, factoring or fuel card reconciliation | The export is the expected side of the books; matching it to statements is still manual |
| Fixed cost is a per-mile allowance | Insurance, truck note and maintenance are one rate you set, not real allocated bills, and that line is left out of the CPA export |
| Driver pay, per diem and taxes not modelled | Net profit here is before owner pay and tax |
| Not run in a live Google Sheet | The Sheet wiring is tested against a fake in Node only; the first real run may need small fixes |
| Account names are generic | Freight Revenue, Fuel, Factoring Fees, Tolls and Lumper may need renaming to match your chart of accounts |

## Files

| File | Purpose |
|---|---|
| `apps-script/loadcalc.js` | The math: per-load calculation, flags, totals, CPA rows, CSV output. Same file runs in Apps Script and Node |
| `apps-script/Code.js` | Google Sheets menu, setup, recalculation on edit and the CPA Export tab |
| `apps-script/appsscript.json` | Apps Script manifest with narrow scopes (this sheet and its menu only, no Drive access) |
| `cli.js` | Runs the same math on a CSV of loads from the command line |
| `samples/loads.csv` | Five sample loads |
| `samples/settings.csv` | Sample settings: mpg, factoring percent, fixed cost per mile, target net per mile |
| `samples/cpa-export-example.csv` | The CPA export produced from the sample loads |
| `test/` | Tests for the math, the command line and the Sheet wiring |
| `run_tests.sh` | Runs all tests and exits non-zero on failure |
| `LICENSE` | MIT license |

All data in `samples/` is synthetic: the loads, lanes, rates, fuel prices and settings are invented and do not come from any real carrier, broker or customer.

## The 90-Second Version

You get a rate confirmation for a load. You type it into one row of a Google Sheet: where it picks up, where it delivers, what it pays, how many loaded miles, how many empty miles to get to the pickup, and today's fuel price.

The sheet instantly fills in what that load really earns. It counts the empty miles too, because the truck burns fuel and wears out driving empty. It takes off the factoring company's cut and a per-mile allowance for insurance and the truck payment. Then it shows the net profit and the profit per mile you actually drove.

If the load loses money it says LOSS. If it makes money but less than your target per mile, it says BELOW TARGET. That is your answer before you accept.

At the end of the week, one menu click fills a CPA Export tab, and you download it as a CSV file your bookkeeper or CPA can import: one line for the income and one for each expense on every load, so nobody types the numbers again.

## Stack

| Part | Choice |
|---|---|
| Where it runs | Google Sheets with Apps Script (V8 runtime) |
| Calculation | Plain JavaScript, no libraries |
| Command line | Node 18 or newer |
| Tests | Node built-in test runner (`node --test`) |
| Export | CSV downloaded from the CPA Export tab, or a local file from the command line |

## License

MIT. See [LICENSE](LICENSE). Free to use, change and share.

<!-- TNDS-FOOTER:BEGIN -->
## Contact

Jacob Johnston | True North Data Strategies LLC, SDVOSB | Colorado Springs, Colorado

jacob@truenorthstrategyops.com | [truenorthstrategyops.com](https://truenorthstrategyops.com) | [pipelinepunks.com](https://pipelinepunks.com)
<!-- TNDS-FOOTER:END -->
