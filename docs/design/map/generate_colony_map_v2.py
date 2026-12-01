#!/usr/bin/env python3
"""Deterministic generator + validator for colony_map_v2.

Produces:
  docs/design/map/colony_map_v2.json
  docs/design/map/colony_map_v2.png
  /workspace/colony_map_v2.png   (preview copy)

v1 is kept for history. v2 is the documented map: the same 41x37 odd-q
board and 12-slot start ring, but with meandering 1-2-hex rivers,
tributaries, a few springs and ponds, more rock/root clusters, and
narrow (1-2 hex) ford / leaf-bridge chokepoints.

6-fold rotational symmetry is enforced by painting a single wedge and
stamping. The validator asserts equal unweighted BFS from each start to
the Great Tree, full passable connectivity, and even 3- and 4-colony
nearest-rival distances.

Run:  python3 generate_colony_map_v2.py
Exit 0 if all asserts pass.
"""
from __future__ import annotations

import json
import math
import sys
from collections import deque
from pathlib import Path

WIDTH, HEIGHT = 41, 37
CX, CY = WIDTH // 2, HEIGHT // 2  # (20, 18)
START_RING = 14

TERRAIN_COST = {
    "open": 1,
    "leaf_litter": 2,
    "roots": 2,
    "ford": 2,
    "leaf_bridge": 2,
    "tree": 1,
    "spring": 2,       # passable source; units can hold it
    "pond": None,      # impassable water body
    "rock": None,
    "water": None,
}
PASSABLE = {t for t, c in TERRAIN_COST.items() if c is not None}
WATERISH = {"water", "ford", "leaf_bridge", "spring", "pond"}
WET_SOURCES = {"water", "ford", "leaf_bridge", "spring", "pond"}

ODDQ_EVEN = [(+1, 0), (+1, -1), (0, -1), (-1, -1), (-1, 0), (0, +1)]
ODDQ_ODD = [(+1, +1), (+1, 0), (0, -1), (-1, 0), (-1, +1), (0, +1)]
AXIAL_DIRS = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def in_bounds(c: int, r: int) -> bool:
    return 0 <= c < WIDTH and 0 <= r < HEIGHT


def neighbors(c: int, r: int) -> list[tuple[int, int]]:
    deltas = ODDQ_ODD if (c & 1) else ODDQ_EVEN
    out = []
    for dc, dr in deltas:
        nc, nr = c + dc, r + dr
        if in_bounds(nc, nr):
            out.append((nc, nr))
    return out


def oddq_to_axial(c: int, r: int) -> tuple[int, int]:
    return c, r - (c - (c & 1)) // 2


def axial_to_oddq(q: int, rr: int) -> tuple[int, int]:
    return q, rr + (q - (q & 1)) // 2


def cube_dist_oddq(c1: int, r1: int, c2: int, r2: int) -> int:
    q1, rr1 = oddq_to_axial(c1, r1)
    q2, rr2 = oddq_to_axial(c2, r2)
    return (abs(q1 - q2) + abs(rr1 - rr2) + abs((-q1 - rr1) - (-q2 - rr2))) // 2


def rotate60_around_center(c: int, r: int, times: int) -> tuple[int, int] | None:
    q0, r0 = oddq_to_axial(CX, CY)
    q, rr = oddq_to_axial(c, r)
    dq, dr = q - q0, rr - r0
    for _ in range(times % 6):
        dq, dr = -dr, dq + dr
    nc, nr = axial_to_oddq(q0 + dq, r0 + dr)
    if not in_bounds(nc, nr):
        return None
    return nc, nr


def orbit(c: int, r: int) -> list[tuple[int, int]]:
    out = []
    for t in range(6):
        pos = rotate60_around_center(c, r, t)
        if pos is not None:
            out.append(pos)
    return out


def pixel(c: int, r: int, size: float) -> tuple[float, float]:
    x = size * (3 / 2) * c
    y = size * math.sqrt(3) * (r + 0.5 * (c & 1))
    return x, y


def angle_of(c: int, r: int) -> float:
    x, y = pixel(c, r, 1.0)
    x0, y0 = pixel(CX, CY, 1.0)
    return (math.degrees(math.atan2(-(y - y0), x - x0)) + 360) % 360


def cube_ring(cx: int, cy: int, radius: int) -> list[tuple[int, int]]:
    q0, r0 = oddq_to_axial(cx, cy)
    dq, dr = AXIAL_DIRS[4][0] * radius, AXIAL_DIRS[4][1] * radius
    q, rr = q0 + dq, r0 + dr
    cells: list[tuple[int, int]] = []
    for i in range(6):
        d = AXIAL_DIRS[i]
        for _ in range(radius):
            cells.append(axial_to_oddq(q, rr))
            q, rr = q + d[0], rr + d[1]
    return cells


def start_slots_on_ring() -> list[tuple[int, int]]:
    ring = cube_ring(CX, CY, START_RING)
    east = (CX + START_RING, CY)
    if east not in ring:
        raise SystemExit(f"due-east hex {east} is not on the ring")
    k0 = ring.index(east)
    step = START_RING // 2
    return [ring[(k0 + i * step) % len(ring)] for i in range(12)]


def hex_line(c0: int, r0: int, c1: int, r1: int) -> list[tuple[int, int]]:
    n = max(1, cube_dist_oddq(c0, r0, c1, r1))
    q0, rr0 = oddq_to_axial(c0, r0)
    q1, rr1 = oddq_to_axial(c1, r1)
    s0, s1 = -q0 - rr0, -q1 - rr1

    def cube_round(qf, rf, sf):
        q, r, s = int(round(qf)), int(round(rf)), int(round(sf))
        dq, dr, ds = abs(q - qf), abs(r - rf), abs(s - sf)
        if dq > dr and dq > ds:
            q = -r - s
        elif dr > ds:
            r = -q - s
        return q, r

    out: list[tuple[int, int]] = []
    for i in range(n + 1):
        t = i / n
        q, rr = cube_round(q0 + (q1 - q0) * t, rr0 + (rr1 - rr0) * t, s0 + (s1 - s0) * t)
        c, r = axial_to_oddq(q, rr)
        if in_bounds(c, r) and (not out or out[-1] != (c, r)):
            out.append((c, r))
    return out


def hex_at_cube_dir(dist: int, ang_deg: float) -> tuple[int, int]:
    ring = [p for p in cube_ring(CX, CY, dist) if in_bounds(*p)]
    if not ring:
        raise SystemExit(f"no in-bounds hexes at cube {dist}")
    best, best_d = ring[0], 1e9
    for c, r in ring:
        d = abs(((angle_of(c, r) - ang_deg + 180) % 360) - 180)
        if d < best_d:
            best, best_d = (c, r), d
    return best


def polyline(points: list[tuple[int, int]]) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    for a, b in zip(points, points[1:]):
        seg = hex_line(*a, *b)
        if out and seg and out[-1] == seg[0]:
            seg = seg[1:]
        out.extend(seg)
    return out


# ---------------------------------------------------------------------------
# Paint
# ---------------------------------------------------------------------------
def reserved_hexes(starts: list[tuple[int, int]]) -> set[tuple[int, int]]:
    res = set()
    for c in range(WIDTH):
        for r in range(HEIGHT):
            if cube_dist_oddq(c, r, CX, CY) <= 2:
                res.add((c, r))
    for sc, sr in starts:
        res.add((sc, sr))
        for n in neighbors(sc, sr):
            res.add(n)
            for n2 in neighbors(*n):
                if cube_dist_oddq(n2[0], n2[1], sc, sr) <= 2:
                    res.add(n2)
        for h in hex_line(sc, sr, CX, CY):
            res.add(h)
    # Close under 6-fold so cube-line rounding cannot cut one river arm
    # and leave its rotation open (that was producing a 1-step 3-colony gap).
    closed = set()
    for c, r in res:
        for q in orbit(c, r):
            closed.add(q)
    return closed


def pair_geodesics(starts: list[tuple[int, int]]) -> list[list[tuple[int, int]]]:
    """Cube lines between *adjacent* used starts (not opposite / far pairs)."""
    rings = [
        [0, 4, 8],       # 3-colony, already adjacent on the ring
        [0, 3, 6, 9],    # 4-colony cardinals
        [0, 2, 5, 7, 10],
    ]
    lines = []
    seen = set()
    for ring in rings:
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            key = tuple(sorted((a, b)))
            if key in seen:
                continue
            seen.add(key)
            lines.append(hex_line(*starts[a], *starts[b]))
    return lines


def designed_main_channel() -> list[tuple[int, int]]:
    """A winding spine in the 0–60° wedge, heading generally 15° but meandering."""
    # (dist, angle) control points — hand-tuned so the channel stays in-wedge
    # and reads as a river, not a straight radial.
    # Stay inside the 0–30° corridor so start-to-tree paths (at 0° and 30°)
    # are not cut, and the channel can meander like a real river.
    controls = [
        (4, 15),
        (5, 11),
        (6, 10),
        (8, 20),
        (9, 22),
        (10, 18),
        (11, 12),
        (13, 9),
        (14, 14),
        (15, 21),
        (16, 23),
        (18, 17),
        (19, 11),
        (21, 13),
        (22, 19),
        (24, 16),
    ]
    pts = []
    for dist, ang in controls:
        try:
            pts.append(hex_at_cube_dir(dist, ang))
        except SystemExit:
            continue
    # extend toward the nearest in-bounds edge along the last heading
    if pts:
        last_ang = 18
        for dist in range(24, 28):
            try:
                far = hex_at_cube_dir(dist, last_ang)
            except SystemExit:
                break
            if far not in pts:
                pts.append(far)
    return polyline(pts)


def designed_tributaries(main: list[tuple[int, int]]) -> list[list[tuple[int, int]]]:
    """Two shorter streams that join the main channel."""
    tributes = []

    def join_nearest(path):
        # snap the last point onto the main channel if a main cell is a neighbor
        if not path:
            return path
        end = path[-1]
        for m in main:
            if m == end or end in neighbors(*m):
                if m != end:
                    path = path + [m]
                return path
        # otherwise hex_line to the closest main cell
        closest = min(main, key=lambda p: cube_dist_oddq(p[0], p[1], *end))
        return path + hex_line(*end, *closest)[1:]

    # Tributary in the 30–60° wedge (between S1 and S2), joining the main
    # channel mid-stream. Keep off the 30° start corridor.
    t1_pts = [hex_at_cube_dir(d, a) for d, a in ((8, 46), (10, 42), (12, 36), (14, 26))]
    tributes.append(join_nearest(polyline(t1_pts)))

    # Short outer tributary on the 0° side of the main channel, joining downstream.
    t2_pts = [hex_at_cube_dir(d, a) for d, a in ((16, 5), (18, 8), (19, 12))]
    tributes.append(join_nearest(polyline(t2_pts)))
    return tributes


def widen_bends(spine: list[tuple[int, int]]) -> set[tuple[int, int]]:
    """Add a single bank hex on the outside of bends so the river is 1–2 hexes wide."""
    extra = set()
    for i, (c, r) in enumerate(spine):
        if i == 0 or i == len(spine) - 1:
            continue
        prev, nxt = spine[i - 1], spine[i + 1]
        # If prev, here, next are not colinear, it's a bend: pick a neighbor
        # that is not on the spine and is further from the straight chord.
        nbs = [n for n in neighbors(c, r) if n not in spine]
        if not nbs:
            continue
        # bend if the two steps aren't the same direction
        if cube_dist_oddq(prev[0], prev[1], nxt[0], nxt[1]) == 2:
            continue  # straight
        # prefer the neighbor on the convex side: farther from the midpoint of prev/next
        mid_pref = max(
            nbs,
            key=lambda p: cube_dist_oddq(p[0], p[1], prev[0], prev[1])
            + cube_dist_oddq(p[0], p[1], nxt[0], nxt[1]),
        )
        extra.add(mid_pref)
    return extra


def paint_map(starts: list[tuple[int, int]]) -> list[list[str]]:
    g = [["open" for _ in range(HEIGHT)] for _ in range(WIDTH)]
    reserved = reserved_hexes(starts)

    def stamp(c, r, terr, override_reserved=False):
        for pc, pr in orbit(c, r):
            if (pc, pr) == (CX, CY):
                continue
            if (not override_reserved) and (pc, pr) in reserved and terr in (
                "water", "rock", "pond"
            ):
                continue
            g[pc][pr] = terr

    def protected(c, r) -> bool:
        return (c, r) in reserved or (c, r) == (CX, CY)

    # --- more leaf litter, roots, and rock (wedge motif, 6-fold) ---
    # Litter bands in the mid-ring, off the start radials
    for dist, ang, rad in (
        (6, 20, 1), (7, 28, 1), (8, 18, 1), (9, 32, 1),
        (10, 16, 1), (14, 28, 1), (15, 8, 1), (18, 32, 1), (20, 10, 1),
    ):
        c, r = hex_at_cube_dir(dist, ang)
        if not protected(c, r):
            stamp(c, r, "leaf_litter")
        if rad:
            for nc, nr in neighbors(c, r):
                if not protected(nc, nr) and cube_dist_oddq(nc, nr, CX, CY) >= 4:
                    stamp(nc, nr, "leaf_litter")

    # Root clusters (larger than v1)
    for dist, ang in (
        (8, 42), (11, 34), (12, 6), (13, 38), (16, 28), (17, 42), (19, 32), (21, 8),
    ):
        c, r = hex_at_cube_dir(dist, ang)
        if not protected(c, r):
            stamp(c, r, "roots")
        for nc, nr in neighbors(c, r):
            if protected(nc, nr):
                continue
            if (nc + 2 * nr) % 2 == 0:
                stamp(nc, nr, "roots")
            # second ring, sparser
            for n2 in neighbors(nc, nr):
                if not protected(*n2) and (n2[0] + n2[1]) % 3 == 0:
                    if cube_dist_oddq(n2[0], n2[1], CX, CY) >= 6:
                        stamp(*n2, "roots")

    # Rock outcrops / short ridges
    for dist, ang in (
        (9, 44), (12, 4), (13, 36), (15, 42), (16, 6), (18, 38), (20, 4), (21, 34),
    ):
        c, r = hex_at_cube_dir(dist, ang)
        if not protected(c, r):
            stamp(c, r, "rock")
        # a short 2-3 hex ridge along a neighbor
        nbs = [n for n in neighbors(c, r) if not protected(*n)]
        for k, n in enumerate(nbs[:2]):
            stamp(*n, "rock")
            if k == 0:
                onward = [m for m in neighbors(*n) if not protected(*m) and m != (c, r)]
                if onward and cube_dist_oddq(onward[0][0], onward[0][1], CX, CY) >= 7:
                    stamp(*onward[0], "rock")

    # --- rivers: meandering main channel + tributaries, 1-2 hexes wide ---
    main = designed_main_channel()
    banks = widen_bends(main)
    tributaries = designed_tributaries(main)
    trib_banks: set[tuple[int, int]] = set()
    for t in tributaries:
        trib_banks |= widen_bends(t)

    def paint_water_cell(c, r, terr="water"):
        if not in_bounds(c, r) or protected(c, r):
            return
        stamp(c, r, terr)

    for c, r in main:
        paint_water_cell(c, r)
    for c, r in banks:
        paint_water_cell(c, r)
    for t in tributaries:
        for c, r in t:
            paint_water_cell(c, r)
    for c, r in trib_banks:
        paint_water_cell(c, r)

    # Springs: source at the head of the main channel, and at the head of tributary 1.
    if main:
        head = main[0]
        # prefer the cell at cube ~4 if it's on the spine
        for c, r in main:
            if cube_dist_oddq(c, r, CX, CY) <= 5 and not protected(c, r):
                head = (c, r)
                break
        stamp(*head, "spring", override_reserved=True)
    # Tributary heads stay as water (or a pond); six springs on the main
    # heads is enough to read as "a few" sources.

    # Ponds: a small 3-hex pool in the upper wedge, off the channel,
    # plus a slightly larger outer pool. 6-fold → 12 ponds / 6+6.
    def paint_pond(dist, ang, extra_neighbors=2):
        c, r = hex_at_cube_dir(dist, ang)
        if protected(c, r):
            return
        stamp(c, r, "pond")
        nbs = [n for n in neighbors(c, r) if not protected(*n)]
        # pick a stable subset
        nbs = sorted(nbs, key=lambda p: (p[0], p[1]))[:extra_neighbors]
        for n in nbs:
            stamp(*n, "pond")

    paint_pond(10, 44, extra_neighbors=2)
    paint_pond(18, 40, extra_neighbors=3)

    # Designed chokepoints: one inner ford and one outer leaf-bridge on the
    # MAIN spine, each a single hex (6-fold → six of each). Pick a spine
    # cell that is width-1 (not a bend bank) at the target distances.
    def spine_at_dist(dist: int) -> tuple[int, int] | None:
        cands = [p for p in main if cube_dist_oddq(p[0], p[1], CX, CY) == dist]
        if not cands:
            cands = [p for p in main if abs(cube_dist_oddq(p[0], p[1], CX, CY) - dist) <= 1]
        if not cands:
            return None
        # prefer a cell that is not also a bend-bank (already only spine)
        return cands[0]

    def first_unprotected(dists, kind):
        for d in dists:
            cell = spine_at_dist(d)
            if cell and not protected(*cell):
                stamp(*cell, kind, override_reserved=True)
                return cell
        return None

    first_unprotected((7, 8, 9), "ford")
    first_unprotected((11, 10, 12), "leaf_bridge")

    # If the main spine was gapped by a reserved corridor, put a 1-hex ford
    # in the gap so the river still reads as one channel and the corridor
    # keeps a narrow crossing.
    for a, b in zip(main, main[1:]):
        if a == b:
            continue
        if b in neighbors(*a):
            continue
        for cell in hex_line(*a, *b)[1:-1]:
            if protected(*cell) or g[cell[0]][cell[1]] in ("open", "leaf_litter", "roots"):
                stamp(*cell, "ford", override_reserved=True)
            elif g[cell[0]][cell[1]] not in ("ford", "leaf_bridge", "spring", "tree"):
                stamp(*cell, "water", override_reserved=False)

    # Clear rocks on start-to-tree and adjacent-rival geodesics so those
    # routes stay walkable. Add a narrow (1-2 hex) ford only when a rival
    # geodesic actually crosses a river, so 3-colony distances stay even
    # without turning the channel into a ford road.
    def water_runs(line):
        runs, cur = [], []
        for p in line:
            if g[p[0]][p[1]] in ("water", "pond"):
                cur.append(p)
            else:
                if cur:
                    runs.append(cur)
                    cur = []
        if cur:
            runs.append(cur)
        return runs

    needed = [hex_line(*s, CX, CY) for s in starts] + pair_geodesics(starts)
    for line in needed:
        for c, r in line:
            if g[c][r] == "rock":
                stamp(c, r, "open", override_reserved=True)
    # Targeted, minimal crossings to keep 3- and 5-colony neighbor
    # distances fair without paving the rivers with fords. Each stamp is
    # 6-fold, so one pick covers the whole orbit.
    def add_one_crossing(a, b):
        line = hex_line(*starts[a], *starts[b])
        candidates = [p for p in line if g[p[0]][p[1]] in ("water", "pond")]
        if not candidates:
            for p in line:
                for n in neighbors(*p):
                    if g[n[0]][n[1]] in ("water", "pond"):
                        candidates.append(n)
        if not candidates:
            return False
        mid = line[len(line) // 2]
        pick = min(candidates, key=lambda p: cube_dist_oddq(p[0], p[1], mid[0], mid[1]))
        to_stamp = [pick]
        # If the river is 2 hexes wide on this line, convert the adjacent
        # water too so the crossing is a real 1–2 hex choke, not a ford
        # with a water hex still blocking the geodesic.
        for n in neighbors(*pick):
            if n in set(line) and g[n[0]][n[1]] in ("water", "pond"):
                to_stamp.append(n)
        for cell in to_stamp[:2]:
            if g[cell[0]][cell[1]] != "leaf_bridge":
                stamp(*cell, "ford", override_reserved=True)
        return True

    # One 120° chord (3-colony) and one 60° chord (5-colony nearest).
    add_one_crossing(0, 4)
    add_one_crossing(5, 7)

    # Tree grove + start pads forced open / tree
    for c, r in reserved:
        if cube_dist_oddq(c, r, CX, CY) <= 2 and g[c][r] in (
            "rock", "water", "leaf_litter", "roots", "pond"
        ):
            g[c][r] = "open"
    g[CX][CY] = "tree"
    for sc, sr in starts:
        g[sc][sr] = "open"
        for c, r in neighbors(sc, sr):
            if g[c][r] in ("rock", "water", "leaf_litter", "roots", "pond"):
                g[c][r] = "open"

    drop_orphan_water(g)
    return g


def drop_orphan_water(grid, min_size: int = 3) -> int:
    seen = set()
    dropped = 0
    # Don't drop springs (1-hex sources are intentional) or single fords.
    droppable = {"water", "pond"}
    keep_anchors = {"spring", "ford", "leaf_bridge"}
    for c in range(WIDTH):
        for r in range(HEIGHT):
            if (c, r) in seen or grid[c][r] not in WATERISH:
                continue
            stack = [(c, r)]
            comp = []
            seen.add((c, r))
            anchors = False
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                if grid[x][y] in keep_anchors:
                    anchors = True
                for n in neighbors(x, y):
                    if n not in seen and grid[n[0]][n[1]] in WATERISH:
                        seen.add(n)
                        stack.append(n)
            if not anchors and len(comp) < min_size and all(grid[x][y] in droppable for x, y in comp):
                for x, y in comp:
                    grid[x][y] = "open"
                    dropped += 1
    return dropped


def close_isolated(grid) -> int:
    dist = bfs(grid, (CX, CY))
    n = 0
    for c in range(WIDTH):
        for r in range(HEIGHT):
            if grid[c][r] in PASSABLE and (c, r) not in dist:
                grid[c][r] = "rock"
                n += 1
    return n


def bfs(grid, origin: tuple[int, int]) -> dict[tuple[int, int], int]:
    oc, orow = origin
    if grid[oc][orow] not in PASSABLE:
        return {}
    dist = {origin: 0}
    q = deque([origin])
    while q:
        c, r = q.popleft()
        for nc, nr in neighbors(c, r):
            if (nc, nr) in dist or grid[nc][nr] not in PASSABLE:
                continue
            dist[(nc, nr)] = dist[(c, r)] + 1
            q.append((nc, nr))
    return dist


def is_wet(grid, c: int, r: int) -> bool:
    if grid[c][r] in WET_SOURCES:
        return True
    return any(grid[nc][nr] in WET_SOURCES for nc, nr in neighbors(c, r))


def used_by_for(i: int) -> list[int]:
    used = []
    if i in (0, 4, 8):
        used.append(3)
    if i in (0, 3, 6, 9):
        used.append(4)
    if i in (0, 2, 5, 7, 10):
        used.append(5)
    return used


def build_slot_docs(starts: list[tuple[int, int]]) -> tuple[list[dict], dict]:
    slots = []
    for i, (c, r) in enumerate(starts):
        q, rr = oddq_to_axial(c, r)
        slots.append({
            "id": f"S{i}",
            "col": c,
            "row": r,
            "q": q,
            "r": rr,
            "angle_deg": round(angle_of(c, r), 1),
            "used_by": used_by_for(i),
        })
    by_count = {
        "3": ["S0", "S4", "S8"],
        "4": ["S0", "S3", "S6", "S9"],
        "5": ["S0", "S2", "S5", "S7", "S10"],
    }
    return slots, by_count


def step_toward(c: int, r: int, tc: int, tr: int) -> tuple[int, int]:
    line = hex_line(c, r, tc, tr)
    return line[1] if len(line) > 1 else (c, r)


def offset_neighbor(c: int, r: int, toward: tuple[int, int], clockwise: bool) -> tuple[int, int]:
    nbs = neighbors(c, r)
    if not nbs:
        return c, r

    def ang(p):
        return math.atan2(
            pixel(p[0], p[1], 1)[1] - pixel(c, r, 1)[1],
            pixel(p[0], p[1], 1)[0] - pixel(c, r, 1)[0],
        )

    nbs = sorted(nbs, key=ang)
    best = min(nbs, key=lambda p: cube_dist_oddq(p[0], p[1], toward[0], toward[1]))
    i = nbs.index(best)
    return nbs[(i + (1 if clockwise else -1)) % len(nbs)]


def build_zones(grid, starts: list[tuple[int, int]]) -> list[dict]:
    def cell(c, r):
        q, rr = oddq_to_axial(c, r)
        return {"col": c, "row": r, "q": q, "r": rr, "wet": is_wet(grid, c, r)}

    def pick_passable(c, r, fallback=None):
        if in_bounds(c, r) and grid[c][r] in PASSABLE and (c, r) != (CX, CY):
            return cell(c, r)
        if fallback and in_bounds(*fallback) and grid[fallback[0]][fallback[1]] in PASSABLE:
            return cell(*fallback)
        for nc, nr in neighbors(c, r):
            if grid[nc][nr] in PASSABLE and (nc, nr) != (CX, CY):
                return cell(nc, nr)
        return None

    zones = []
    sap = []
    for ang in (0, 60, 120, 180, 240, 300):
        c, r = hex_at_cube_dir(2, ang)
        if grid[c][r] in PASSABLE and (c, r) != (CX, CY):
            sap.append(cell(c, r))
    zones.append({
        "id": "tree_sap",
        "kind": "lab_input",
        "notes": "Fixed Great Tree sap at cube distance 2. Shared; not a start-lane RICH pocket.",
        "cells": sap,
    })

    for i, (sc, sr) in enumerate(starts):
        mid = (sc, sr)
        for _ in range(3):
            mid = step_toward(mid[0], mid[1], CX, CY)
        rich_pos = offset_neighbor(mid[0], mid[1], (CX, CY), clockwise=True)
        rich = pick_passable(rich_pos[0], rich_pos[1], mid)
        away = max(neighbors(sc, sr), key=lambda p: cube_dist_oddq(p[0], p[1], CX, CY))
        side = offset_neighbor(sc, sr, (CX, CY), clockwise=False)
        lesser = [p for p in (pick_passable(*away), pick_passable(*side)) if p]
        zones.append({
            "id": f"rich_S{i}",
            "kind": "start_rich",
            "start": f"S{i}",
            "notes": "RICH pocket for this start's lane. Prefer a wet cell if one is in the pocket (moisture bonus, §3.7).",
            "cells": [rich] if rich else [],
        })
        zones.append({
            "id": f"near_S{i}",
            "kind": "start_near",
            "start": f"S{i}",
            "notes": "Lesser nearby nodes. Seed a mix here so the start is missing at least one type; total value matches every other used start.",
            "cells": lesser,
        })

    mid = []
    seen = set()
    for ang in range(15, 360, 30):
        c, r = hex_at_cube_dir(8, ang)
        if grid[c][r] not in PASSABLE:
            for nc, nr in neighbors(c, r):
                if grid[nc][nr] in PASSABLE and (nc, nr) != (CX, CY):
                    c, r = nc, nr
                    break
        if (c, r) not in seen and grid[c][r] in PASSABLE:
            mid.append(cell(c, r))
            seen.add((c, r))
    for ang in (15, 75, 135, 195, 255, 315):
        c, r = hex_at_cube_dir(12, ang)
        if grid[c][r] not in PASSABLE:
            for nc, nr in neighbors(c, r):
                if grid[nc][nr] in PASSABLE:
                    c, r = nc, nr
                    break
        if (c, r) not in seen and grid[c][r] in PASSABLE:
            mid.append(cell(c, r))
            seen.add((c, r))
    zones.append({
        "id": "mid_belt",
        "kind": "mid",
        "notes": "Evenly spread mid-map node sites; richness randomized at seed. Wet cells in this belt take the moisture bonus.",
        "cells": mid,
    })
    return zones


def collect_water_features(grid) -> dict:
    def cell(c, r):
        q, rr = oddq_to_axial(c, r)
        return {"col": c, "row": r, "q": q, "r": rr}

    springs, fords, bridges = [], [], []
    pond_cells = []
    for c in range(WIDTH):
        for r in range(HEIGHT):
            t = grid[c][r]
            if t == "spring":
                springs.append(cell(c, r))
            elif t == "ford":
                fords.append(cell(c, r))
            elif t == "leaf_bridge":
                bridges.append(cell(c, r))
            elif t == "pond":
                pond_cells.append((c, r))

    # cluster pond cells into components
    seen = set()
    ponds = []
    for p in pond_cells:
        if p in seen:
            continue
        stack = [p]
        seen.add(p)
        comp = []
        while stack:
            x, y = stack.pop()
            comp.append((x, y))
            for n in neighbors(x, y):
                if n not in seen and grid[n[0]][n[1]] == "pond":
                    seen.add(n)
                    stack.append(n)
        ponds.append({
            "id": f"pond_{len(ponds)}",
            "cells": [cell(*q) for q in sorted(comp)],
            "control_adjacent": True,
            "notes": "Impassable. Controlled by holding adjacent passable hexes, or by a Scent majority on those hexes (PROPOSED, §3.7).",
        })
    return {
        "springs": [
            {**s, "id": f"spring_{i}", "passable": True,
             "notes": "Passable source (move cost 2). Controlled by a unit on the hex, or a Scent majority (PROPOSED, §3.7)."}
            for i, s in enumerate(springs)
        ],
        "ponds": ponds,
        "fords": [
            {**s, "id": f"ford_{i}", "passable": True,
             "notes": "Narrow chokepoint (move cost 2). Holder can tax or block a trade route that crosses it (PROPOSED, §3.7)."}
            for i, s in enumerate(fords)
        ],
        "leaf_bridges": [
            {**s, "id": f"leaf_bridge_{i}", "passable": True,
             "notes": "Narrow chokepoint (move cost 2). Same control / toll rule as a ford (PROPOSED, §3.7)."}
            for i, s in enumerate(bridges)
        ],
        "moisture": "A passable hex is wet if it is a spring or it is adjacent to water, pond, spring, ford, or leaf-bridge. Wet nodes are richer (PLACEHOLDER, §3.7).",
    }


def nearest_rival_distances(grid, slots, ids) -> dict[str, int]:
    pos = {s["id"]: (s["col"], s["row"]) for s in slots}
    out = {}
    for sid in ids:
        distm = bfs(grid, pos[sid])
        out[sid] = min(distm[pos[oid]] for oid in ids if oid != sid)
    return out


def second_nearest(grid, slots, ids) -> dict[str, list[tuple[str, int]]]:
    pos = {s["id"]: (s["col"], s["row"]) for s in slots}
    out = {}
    for sid in ids:
        distm = bfs(grid, pos[sid])
        ranks = sorted((distm[pos[oid]], oid) for oid in ids if oid != sid)
        out[sid] = [(oid, d) for d, oid in ranks[:2]]
    return out


def validate(grid, slots, by_count) -> dict:
    from_tree = bfs(grid, (CX, CY))
    passable = sum(1 for c in range(WIDTH) for r in range(HEIGHT) if grid[c][r] in PASSABLE)
    report = {
        "tree": {
            "col": CX, "row": CY,
            "reachable_from_tree": len(from_tree),
            "passable_hexes": passable,
            "fully_connected": len(from_tree) == passable,
        },
        "by_player_count": {},
        "ok": True,
        "errors": [],
    }
    if len(from_tree) != passable:
        report["ok"] = False
        report["errors"].append(
            f"passable connectivity failed: reachable {len(from_tree)} / {passable}"
        )

    all_ids = [s["id"] for s in slots]
    all_tree = [from_tree.get((s["col"], s["row"])) for s in slots]
    if any(d is None for d in all_tree):
        report["ok"] = False
        report["errors"].append(f"a start is disconnected from the tree: {list(zip(all_ids, all_tree))}")
    elif len(set(all_tree)) != 1:
        report["ok"] = False
        report["errors"].append(f"12-slot tree BFS not equal: {list(zip(all_ids, all_tree))}")
    report["all_slots_tree_bfs"] = dict(zip(all_ids, all_tree))

    for n, ids in by_count.items():
        pts = [s for s in slots if s["id"] in ids]
        dists = [from_tree.get((s["col"], s["row"]), -1) for s in pts]
        rivals = nearest_rival_distances(grid, slots, ids)
        block = {
            "starts": ids,
            "tree_bfs": dict(zip(ids, dists)),
            "tree_bfs_equal": len(set(dists)) == 1 and all(d >= 0 for d in dists),
            "nearest_rival_bfs": rivals,
            "nearest_rival_unique_values": sorted(set(rivals.values())),
            "second_nearest_bfs": second_nearest(grid, slots, ids),
        }
        if not block["tree_bfs_equal"]:
            report["ok"] = False
            report["errors"].append(f"{n}-player tree BFS not equal: {block['tree_bfs']}")
        if n in ("3", "4") and len(set(rivals.values())) != 1:
            report["ok"] = False
            report["errors"].append(f"{n}-player nearest-rival distances are uneven: {rivals}")
        if n == "5":
            block["imbalance"] = (
                "5 colonies cannot sit at 72° spacing on this 12-slot / 6-fold ring. "
                "The most even subset is S0,S2,S5,S7,S10 (slot steps 2,3,2,3,2). "
                "Tree BFS is equal and every start's nearest rival is the same distance, "
                "but S0 sits between two 60° gaps and therefore has two rivals at that "
                "nearest distance; the other four have one nearest and a farther second."
            )
        report["by_player_count"][n] = block
    return report


def write_json(path: Path, grid, slots, by_count, zones, features, report) -> None:
    hexes = []
    for c in range(WIDTH):
        for r in range(HEIGHT):
            q, rr = oddq_to_axial(c, r)
            hexes.append({
                "col": c, "row": r, "q": q, "r": rr,
                "terrain": grid[c][r],
                "move_cost": TERRAIN_COST[grid[c][r]],
                "wet": is_wet(grid, c, r),
            })
    tq, tr = oddq_to_axial(CX, CY)
    doc = {
        "id": "colony_map_v2",
        "version": 2,
        "supersedes": "colony_map_v1",
        "width": WIDTH,
        "height": HEIGHT,
        "coordinate_system": {
            "type": "odd-q offset",
            "orientation": "pointy-top",
            "origin": "col 0, row 0 is the north-west corner of the rectangle",
            "center": {"col": CX, "row": CY},
            "to_axial": "q = col;  r = row - (col - (col & 1)) // 2",
            "to_cube": "x = q;  z = r;  y = -x - z",
            "neighbors": (
                "odd-q: even columns use (+1,0),(+1,-1),(0,-1),(-1,-1),(-1,0),(0,+1); "
                "odd columns use (+1,+1),(+1,0),(0,-1),(-1,0),(-1,+1),(0,+1)"
            ),
            "note": (
                "Design-map convention. The live sim (app/src/sim/hex.ts) uses axial "
                "coordinates; a loader MUST convert odd-q (col,row) to axial (q,r) "
                "with the formula above, then place the Great Tree at the converted center."
            ),
        },
        "tree": {"col": CX, "row": CY, "q": tq, "r": tr, "terrain": "tree"},
        "terrain_types": {
            "open": {"move_cost": 1, "impassable": False},
            "leaf_litter": {"move_cost": 2, "impassable": False},
            "roots": {"move_cost": 2, "impassable": False},
            "ford": {"move_cost": 2, "impassable": False, "notes": "Narrow river crossing / chokepoint."},
            "leaf_bridge": {"move_cost": 2, "impassable": False, "notes": "Narrow leaf-bridge crossing / chokepoint."},
            "tree": {"move_cost": 1, "impassable": False, "notes": "Great Tree landmark; walkable."},
            "spring": {"move_cost": 2, "impassable": False, "notes": "Passable water source. Controllable (PROPOSED, §3.7)."},
            "pond": {"move_cost": None, "impassable": True, "notes": "Impassable pool. Controlled from adjacent hexes (PROPOSED, §3.7)."},
            "rock": {"move_cost": None, "impassable": True},
            "water": {"move_cost": None, "impassable": True},
        },
        "starts": {
            "slots": slots,
            "by_player_count": by_count,
            "ring_cube_radius": START_RING,
            "notes": (
                "Same 12-slot ring as v1. 3 colonies use S0,S4,S8; 4 use S0,S3,S6,S9; "
                "5 use S0,S2,S5,S7,S10. Unused slots stay empty. See fairness.5 for the "
                "5-player second-nearest imbalance."
            ),
        },
        "seeding_zones": zones,
        "water_features": features,
        "lane_rules": {
            "summary": (
                "Resources are spread evenly but randomized in richness. Every start "
                "gets the same total resource value and a different mix. Every start "
                "gets at least one RICH resource nearby, but not all types. Trade "
                "covers what you lack. Wet hexes make a node richer (PLACEHOLDER moisture bonus)."
            ),
            "rich_lane_pairings_PROPOSED": {
                "protein": "military / Caste Evolution",
                "honeydew": "economy, trade, and Pheromone (helped by water control / wet aphids)",
                "lab_input": "Knowledge / Evolution (fungus, sap; helped by wet fungus and irrigation)",
            },
            "fairness": (
                "At match seed, assign each USED start one RICH type in its rich_S* zone "
                "and a complementary mix in near_S* so totals match. mid_belt and tree_sap "
                "are shared. Exact unit values and the 3/4/5 lane-assignment table are OPEN."
            ),
        },
        "fairness": report["by_player_count"],
        "hexes": hexes,
    }
    path.write_text(json.dumps(doc, indent=2) + "\n")


def hex_corners(cx: float, cy: float, size: float) -> list[tuple[float, float]]:
    pts = []
    for i in range(6):
        a = math.radians(30 + 60 * i)
        pts.append((cx + size * math.cos(a), cy + size * math.sin(a)))
    return pts


def write_png(path: Path, grid, slots, by_count) -> None:
    from PIL import Image, ImageDraw, ImageFont

    SIZE = 15
    xs, ys = [], []
    for c in range(WIDTH):
        for r in range(HEIGHT):
            x, y = pixel(c, r, SIZE)
            xs.append(x)
            ys.append(y)
    pad_l, pad_t, pad_r, pad_b = 28, 70, 280, 32
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    W = int(maxx - minx + SIZE * 2 + pad_l + pad_r)
    H = int(maxy - miny + SIZE * 2 + pad_t + pad_b)
    ox, oy = pad_l + SIZE - minx, pad_t + SIZE - miny

    COLORS = {
        "open": (232, 213, 163),
        "open_wet": (196, 206, 150),
        "leaf_litter": (196, 165, 116),
        "leaf_litter_wet": (168, 170, 118),
        "roots": (139, 90, 43),
        "ford": (70, 160, 196),
        "leaf_bridge": (96, 140, 168),
        "tree": (28, 110, 60),
        "spring": (90, 220, 220),
        "pond": (28, 80, 150),
        "rock": (92, 92, 96),
        "water": (36, 98, 168),
    }
    OUTLINE = (72, 56, 36)

    img = Image.new("RGB", (W, H), (28, 24, 20))
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
        font_b = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
        font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 11)
        font_xs = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 10)
        font_title = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
        font_tree = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 11)
    except Exception:
        font = font_b = font_sm = font_xs = font_title = font_tree = ImageFont.load_default()

    def ctr(c, r):
        x, y = pixel(c, r, SIZE)
        return x + ox, y + oy

    for c in range(WIDTH):
        for r in range(HEIGHT):
            terr = grid[c][r]
            cx, cy = ctr(c, r)
            fill = COLORS[terr]
            if terr in ("open", "leaf_litter") and is_wet(grid, c, r):
                fill = COLORS["open_wet"] if terr == "open" else COLORS["leaf_litter_wet"]
            pts = hex_corners(cx, cy, SIZE - 0.35)
            draw.polygon(pts, fill=fill, outline=OUTLINE)
            if terr == "ford":
                draw.line((cx - 6, cy, cx + 6, cy), fill=(20, 50, 80), width=2)
                draw.line((cx, cy - 4, cx, cy + 4), fill=(20, 50, 80), width=1)
            elif terr == "leaf_bridge":
                draw.line((cx - 6, cy - 2, cx + 6, cy - 2), fill=(80, 50, 20), width=2)
                draw.line((cx - 6, cy + 2, cx + 6, cy + 2), fill=(80, 50, 20), width=2)
            elif terr == "spring":
                draw.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=(230, 255, 255), outline=(20, 80, 90), width=1)

    tx, ty = ctr(CX, CY)
    for rad, col in ((18, (212, 175, 55)), (14, (20, 80, 45)), (10, (36, 130, 70))):
        draw.ellipse((tx - rad, ty - rad, tx + rad, ty + rad), outline=col, width=2)
    draw.ellipse((tx - 8, ty - 8, tx + 8, ty + 8), fill=(24, 100, 52), outline=(212, 175, 55), width=2)
    draw.rectangle((tx - 22, ty + 16, tx + 22, ty + 30), fill=(28, 24, 20))
    draw.text((tx, ty + 22), "TREE", font=font_tree, fill=(255, 220, 130), anchor="mm")

    for s in slots:
        sx, sy = ctr(s["col"], s["row"])
        draw.ellipse((sx - 11, sy - 11, sx + 11, sy + 11), fill=(176, 36, 32), outline=(255, 232, 200), width=2)
        label = s["id"][1:]
        labelf = font_b if len(label) == 1 else font_xs
        draw.text((sx, sy - 1), label, font=labelf, fill="white", anchor="mm")
        if s["used_by"]:
            badge = "·".join(str(n) for n in s["used_by"])
            bw = max(18, int(font_xs.getlength(badge) + 8))
            draw.rounded_rectangle((sx - bw / 2, sy + 11, sx + bw / 2, sy + 24), radius=3, fill=(28, 24, 20), outline=(210, 170, 110))
            draw.text((sx, sy + 17), badge, font=font_xs, fill=(255, 214, 150), anchor="mm")

    map_right = W - pad_r
    draw.text((map_right / 2, 18), "Colony map v2  —  41×37 odd-q hexes", font=font_title, fill=(240, 230, 210), anchor="mm")
    draw.text((map_right / 2, 42), "Meandering rivers, springs, ponds. Starts: slot id, badge = 3 / 4 / 5-colony use.", font=font, fill=(200, 190, 170), anchor="mm")

    lx, ly = W - 260, 64
    draw.rounded_rectangle((lx - 14, ly - 16, W - 14, H - 18), radius=8, fill=(40, 34, 28), outline=(90, 75, 55))
    draw.text((lx, ly), "Terrain", font=font_b, fill=(240, 230, 210))
    ly += 18
    legend = [
        ("open", "Open (cost 1)"),
        ("open_wet", "Wet bank (moisture)"),
        ("leaf_litter", "Leaf litter (cost 2)"),
        ("roots", "Roots (cost 2)"),
        ("water", "River (impassable)"),
        ("ford", "Ford — narrow choke"),
        ("leaf_bridge", "Leaf-bridge — narrow choke"),
        ("spring", "Spring (source, cost 2)"),
        ("pond", "Pond (impassable)"),
        ("rock", "Rock (impassable)"),
        ("tree", "Great Tree"),
    ]
    for key, label in legend:
        col = COLORS[key]
        draw.polygon(hex_corners(lx + 8, ly + 8, 7), fill=col, outline=(20, 16, 12))
        if key == "spring":
            draw.ellipse((lx + 5, ly + 5, lx + 11, ly + 11), fill=(230, 255, 255), outline=(20, 80, 90))
        draw.text((lx + 22, ly + 8), label, font=font_sm, fill=(230, 220, 200), anchor="lm")
        ly += 18
    ly += 4
    draw.text((lx, ly), "Starts", font=font_b, fill=(240, 230, 210))
    ly += 18
    draw.ellipse((lx, ly, lx + 16, ly + 16), fill=(176, 36, 32), outline=(255, 232, 200))
    draw.text((lx + 22, ly + 8), "Slot id  (badge = 3·4·5 use)", font=font_sm, fill=(230, 220, 200), anchor="lm")
    ly += 22
    draw.text((lx, ly), "Who uses which slot", font=font_b, fill=(240, 230, 210))
    ly += 16
    for n, ids in (("3 colonies", by_count["3"]), ("4 colonies", by_count["4"]), ("5 colonies", by_count["5"])):
        draw.text((lx, ly), f"{n}:  {', '.join(ids)}", font=font_sm, fill=(230, 220, 200))
        ly += 15
    ly += 6
    draw.text((lx, ly), "5-colony note", font=font_b, fill=(240, 230, 210))
    ly += 15
    note = (
        "Tree distance is equal for every count, and each 5-colony start has the same nearest-rival distance. "
        "S0 has two rivals at that distance; the others have one. 72° cannot land on this 12-slot ring."
    )
    line = ""
    for w in note.split():
        trial = (line + " " + w).strip()
        if font_sm.getlength(trial) < 230:
            line = trial
        else:
            draw.text((lx, ly), line, font=font_sm, fill=(200, 190, 170))
            ly += 14
            line = w
    if line:
        draw.text((lx, ly), line, font=font_sm, fill=(200, 190, 170))

    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG")


def terrain_counts(grid) -> dict[str, int]:
    counts: dict[str, int] = {}
    for c in range(WIDTH):
        for r in range(HEIGHT):
            counts[grid[c][r]] = counts.get(grid[c][r], 0) + 1
    return counts


def main() -> int:
    here = Path(__file__).resolve().parent
    starts = start_slots_on_ring()
    for c, r in starts:
        if not in_bounds(c, r):
            raise SystemExit(f"start {c,r} is off the map")
        if min(c, r, WIDTH - 1 - c, HEIGHT - 1 - r) < 2:
            raise SystemExit(f"start {c,r} is too close to the edge")

    grid = paint_map(starts)
    isolated = close_isolated(grid)
    slots, by_count = build_slot_docs(starts)
    zones = build_zones(grid, starts)
    features = collect_water_features(grid)
    report = validate(grid, slots, by_count)
    counts = terrain_counts(grid)

    print("=== colony_map_v2 validator ===")
    print(
        f"grid: {WIDTH}x{HEIGHT} odd-q  tree=({CX},{CY})  start_ring_cube={START_RING}  "
        f"passable={report['tree']['passable_hexes']}  "
        f"reachable_from_tree={report['tree']['reachable_from_tree']}  "
        f"fully_connected={report['tree']['fully_connected']}  "
        f"isolated_filled_as_rock={isolated}"
    )
    print("terrain counts:", {k: counts[k] for k in sorted(counts)})
    print(
        f"water features: springs={len(features['springs'])}  "
        f"ponds={len(features['ponds'])}  "
        f"fords={len(features['fords'])}  "
        f"leaf_bridges={len(features['leaf_bridges'])}"
    )
    print(f"all-slot tree BFS: {report['all_slots_tree_bfs']}")
    for n in ("3", "4", "5"):
        block = report["by_player_count"][n]
        print(f"\n{n} colonies  starts={block['starts']}")
        print(f"  tree BFS:          {block['tree_bfs']}  equal={block['tree_bfs_equal']}")
        print(f"  nearest-rival BFS: {block['nearest_rival_bfs']}  unique={block['nearest_rival_unique_values']}")
        print(f"  second-nearest:    {block['second_nearest_bfs']}")
        if "imbalance" in block:
            print(f"  imbalance: {block['imbalance']}")
    if report["errors"]:
        print("\nERRORS:")
        for e in report["errors"]:
            print(" -", e)
    else:
        print(
            "\nASSERTS PASSED: all passable hexes connected to the tree; "
            "equal tree BFS for every start; 3- and 4-colony nearest-rival distances even."
        )

    json_path = here / "colony_map_v2.json"
    png_path = here / "colony_map_v2.png"
    write_json(json_path, grid, slots, by_count, zones, features, report)
    write_png(png_path, grid, slots, by_count)
    copy = Path("/workspace/colony_map_v2.png")
    copy.write_bytes(png_path.read_bytes())
    print(f"\nwrote {json_path}  ({json_path.stat().st_size} bytes)")
    print(f"wrote {png_path}  ({png_path.stat().st_size} bytes)")
    print(f"wrote {copy}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
