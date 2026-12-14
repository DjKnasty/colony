#!/usr/bin/env python3
"""Print the next unchecked overnight item (status todo).

Exit 0 and print the item when one is ready.
Exit 1 when the queue has no todo item left.
Exit 2 when the hard stop (2026-12-15 11:30 America/New_York) has passed.
"""
from __future__ import annotations

import re
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

DEADLINE = datetime(2026, 12, 15, 11, 30, tzinfo=ZoneInfo("America/New_York"))
HEADING = re.compile(r"^## \[ \] (COL-\d+)\b", re.M)
STATUS = re.compile(r"\*\*Status:\*\*\s*([A-Za-z-]+)")


def queue_path() -> Path:
    return Path(__file__).resolve().parents[2] / "OVERNIGHT_QUEUE.md"


def sections(text: str) -> list[str]:
    parts = re.split(r"(?=^## \[[ xX]\] COL-\d+)", text, flags=re.M)
    return [p for p in parts if p.startswith("## ")]


def main() -> int:
    now = datetime.now(ZoneInfo("America/New_York"))
    if now >= DEADLINE:
        print(
            "STOP: hard stop 2026-12-15 11:30 America/New_York has passed. "
            "Do not start another item, do not merge, do not deploy.",
            file=sys.stderr,
        )
        return 2
    path = queue_path()
    if not path.is_file():
        print(f"Missing {path}", file=sys.stderr)
        return 1
    for section in sections(path.read_text()):
        heading = HEADING.match(section)
        if not heading:
            continue
        status = STATUS.search(section)
        state = status.group(1) if status else "todo"
        if state != "todo":
            continue
        sys.stdout.write(section.strip() + "\n")
        return 0
    print("No unchecked todo items.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
