#!/usr/bin/env python3
"""Update one overnight item's status and result.

Usage:
  mark_done.py COL-01
  mark_done.py COL-01 done "Camera recenters on layer change."
  mark_done.py COL-01 blocked "Two attempts failed: tsc error in MapView."
  mark_done.py COL-01 in-progress

done checks the box. blocked and in-progress leave it unchecked.
Only the named item's section is edited.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ALLOWED = {"todo", "in-progress", "done", "blocked"}
SECTION = re.compile(r"(?=^## \[[ xX]\] COL-\d+)", re.M)


def queue_path() -> Path:
    return Path(__file__).resolve().parents[2] / "OVERNIGHT_QUEUE.md"


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: mark_done.py COL-01 [done|blocked|in-progress|todo] [result]", file=sys.stderr)
        return 2
    item = sys.argv[1].upper()
    if not re.fullmatch(r"COL-\d+", item):
        print(f"Bad id {sys.argv[1]!r}", file=sys.stderr)
        return 2
    status = "done"
    result = ""
    if len(sys.argv) >= 3 and sys.argv[2] in ALLOWED:
        status = sys.argv[2]
        result = " ".join(sys.argv[3:]).strip()
    elif len(sys.argv) >= 3:
        result = " ".join(sys.argv[2:]).strip()
    path = queue_path()
    text = path.read_text()
    chunks = SECTION.split(text)
    found = False
    out: list[str] = []
    for chunk in chunks:
        heading = re.match(rf"^## \[[ xX]\] {item}\b", chunk)
        if not heading:
            out.append(chunk)
            continue
        found = True
        box = "x" if status == "done" else " "
        chunk = re.sub(rf"^## \[[ xX]\] {item}\b", f"## [{box}] {item}", chunk, count=1, flags=re.M)
        chunk = re.sub(r"\*\*Status:\*\*\s*[A-Za-z-]+", f"**Status:** {status}", chunk, count=1)
        if result:
            chunk = re.sub(
                r"\*\*Result:\*\*.*",
                f"**Result:** {result}",
                chunk,
                count=1,
            )
        out.append(chunk)
    if not found:
        print(f"{item} not found in {path}", file=sys.stderr)
        return 1
    path.write_text("".join(out))
    print(f"{item} -> {status}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
