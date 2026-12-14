#!/usr/bin/env bash
# Print the next unchecked OVERNIGHT_QUEUE.md item (status todo).
# Exit 2 after the hard stop: 2026-12-15 11:30 America/New_York.
set -euo pipefail
cd "$(dirname "$0")"
exec python3 ./next_item.py
