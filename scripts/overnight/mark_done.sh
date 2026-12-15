#!/usr/bin/env bash
# Mark one queue item. Does not merge, push, or deploy.
#   scripts/overnight/mark_done.sh COL-01
#   scripts/overnight/mark_done.sh COL-01 done "what changed"
#   scripts/overnight/mark_done.sh COL-01 blocked "why it stopped"
#   scripts/overnight/mark_done.sh COL-01 in-progress
set -euo pipefail
cd "$(dirname "$0")"
exec python3 ./mark_done.py "$@"
