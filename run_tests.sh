#!/usr/bin/env bash
# Runs the test suite from this folder. Needs Node 18 or newer. No network, no installs.
set -euo pipefail
cd "$(dirname "$0")"
node --test test/*.test.js
