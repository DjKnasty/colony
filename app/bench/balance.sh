#!/usr/bin/env bash
# Full balance sweep in parallel; prints the win-rate table. Usage: bench/balance.sh [tag]
cd "$(dirname "$0")/.." && T=${1:-run} && rm -f /tmp/bal_${T}_*.json
run() { N=$1 SEEDS=$2 PART=$3 OUT=/tmp/bal_${T}_$1_${3/\//of}.json npx jest --testPathIgnorePatterns /node_modules/ --testMatch '**/bench/balance.test.ts' --silent >/dev/null 2>&1; }
run 2 12 0/2 & run 2 12 1/2 & run 3 8 0/2 & run 3 8 1/2 & run 4 16 0/2 & run 4 16 1/2 & run 5 60 0/3 & run 5 60 1/3 & run 5 60 2/3 & wait
node bench/balance-report.mjs /tmp/bal_${T}_*.json
