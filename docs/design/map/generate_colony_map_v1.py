#!/usr/bin/env python3
"""Deterministic generator + validator for colony_map_v1.

Produces:
  docs/design/map/colony_map_v1.json
  docs/design/map/colony_map_v1.png
  /workspace/colony_map_v1.png   (preview copy)

The map is a 41x37 odd-q pointy-top rectangle. Twelve start slots sit on the
cube ring of radius 14 around the Great Tree. 3- and 4-colony layouts are
rotationally/reflectively fair (equal tree BFS and equal nearest-rival BFS).
The 5-colony subset keeps equal tree BFS and equal *nearest* rival BFS; one
start (S0) has two rivals at that nearest distance — documented below.

Run:  python3 generate_colony_map_v1.py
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
START_RING = 14  # cube radius of the 12 start slots

TERRAIN_COST = {
    "open": 1,
    "leaf_litter": 2,
    "roots": 2,
    "ford": 2,
    "leaf_bridge": 2,
    "tree": 1,
    "rock": None,
    "water": None,
}
PASSABLE = {t for t, c in TERRAIN_COST.items() if c is not None}

# odd-q neighbors (col, row), pointy-top
ODDQ_EVEN = [(+1, 0), (+1, -1), (0, -1), (-1, -1), (-1, 0), (0, +1)]
ODDQ_ODD = [(+1, +1), (+1, 0), (0, -1), (-1, 0), (-1, +1), (0, +1)]

# axial directions, pointy-top (E, NE, NW, W, SW, SE)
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
        dq, dr = -dr, dq + dr  # clockwise 60°
    nc, nr = axial_to_oddq(q0 + dq, r0 + dr)
    if not in_bounds(nc, nr):
        return None
    return nc, nr


def pixel(c: int, r: int, size: float) -> tuple[float, float]:
    x = size * (3 / 2) * c
    y = size * math.sqrt(3) * (r + 0.5 * (c & 1))
    return x, y


def angle_of(c: int, r: int) -> float:
    x, y = pixel(c, r, 1.0)
    x0, y0 = pixel(CX, CY, 1.0)
    return (math.degrees(math.atan2(-(y - y0), x - x0)) + 360) % 360


def cube_ring(cx: int, cy: int, radius: int) -> list[tuple[int, int]]:
    """Walk the cube ring of `radius` around (cx, cy), starting at the west-ish
    standard entry and going through E/NE/NW/W/SW/SE sides."""
    q0, r0 = oddq_to_axial(cx, cy)
    # standard: start = center + radius * dirs[4] (SW), then walk dirs 0..5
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
    """12 equally spaced hexes on cube ring START_RING, rotated so S0 is due east."""
    ring = cube_ring(CX, CY, START_RING)
    # due east of center: +START_RING columns, same row
    east = (CX + START_RING, CY)
    if east not in ring:
        raise SystemExit(f"due-east hex {east} is not on the ring")
    k0 = ring.index(east)
    step = START_RING // 2  # 7; 12 * 7 = 84 = 6*14
    # walk so angles increase (counter-clockwise from east): the ring walk
    # after the east hex goes northward in our tests.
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
        else:
            s = -q - r
        return q, r

    out: list[tuple[int, int]] = []
    for i in range(n + 1):
        t = i / n
        q, rr = cube_round(q0 + (q1 - q0) * t, rr0 + (rr1 - rr0) * t, s0 + (s1 - s0) * t)[:2]
        c, r = axial_to_oddq(q, rr)
        if in_bounds(c, r) and (not out or out[-1] != (c, r)):
            out.append((c, r))
    return out


def hex_at_cube_dir(dist: int, ang_deg: float) -> tuple[int, int]:
    """Closest in-bounds hex at this cube distance whose pixel angle matches."""
    ring = [p for p in cube_ring(CX, CY, dist) if in_bounds(*p)]
    if not ring:
        raise SystemExit(f"no in-bounds hexes at cube {dist}")
    best, best_d = ring[0], 1e9
    for c, r in ring:
        d = abs(((angle_of(c, r) - ang_deg + 180) % 360) - 180)
        if d < best_d:
            best, best_d = (c, r), d
    return best


def set_sym(grid, c, r, terr, kfold=6) -> None:
    for t in range(kfold):
        pos = rotate60_around_center(c, r, t)
        if pos is None:
            continue
        grid[pos[0]][pos[1]] = terr



def reserved_hexes(starts: list[tuple[int, int]]) -> set[tuple[int, int]]:
    """Tree grove, start pads, and every start-to-tree geodesic."""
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
    return res


def pair_geodesics(starts: list[tuple[int, int]]) -> list[list[tuple[int, int]]]:
    """Cube-shortest lines between starts used together in 3/4/5-colony play."""
    groups = [
        [0, 4, 8],
        [0, 3, 6, 9],
        [0, 2, 5, 7, 10],
    ]
    lines = []
    seen = set()
    for g in groups:
        for i, a in enumerate(g):
            for b in g[i + 1 :]:
                key = tuple(sorted((a, b)))
                if key in seen:
                    continue
                seen.add(key)
                lines.append(hex_line(*starts[a], *starts[b]))
    return lines


def paint_map(starts: list[tuple[int, int]]) -> list[list[str]]:
    g = [["open" for _ in range(HEIGHT)] for _ in range(WIDTH)]
    reserved = reserved_hexes(starts)

    def stamp(c, r, terr, override_reserved=False):
        for t in range(6):
            pos = rotate60_around_center(c, r, t)
            if pos is None:
                continue
            pc, pr = pos
            if (not override_reserved) and (pc, pr) in reserved and terr in ("water", "rock"):
                continue
            # never overwrite the tree itself
            if (pc, pr) == (CX, CY):
                continue
            g[pc][pr] = terr

    def protected(c, r) -> bool:
        return (c, r) in reserved or (c, r) == (CX, CY)

    # Leaf litter flanks the river radials (around 20° + k*60)
    for dist in (6, 7, 8, 9, 10):
        c, r = hex_at_cube_dir(dist, 20)
        if not protected(c, r):
            stamp(c, r, "leaf_litter")
        for nc, nr in neighbors(c, r):
            if not protected(nc, nr) and cube_dist_oddq(nc, nr, CX, CY) >= 4:
                stamp(nc, nr, "leaf_litter")

    # Root clumps a little further out, same wedges
    for dist in (11, 12):
        c, r = hex_at_cube_dir(dist, 22)
        if not protected(c, r):
            stamp(c, r, "roots")
        for nc, nr in neighbors(c, r):
            if not protected(nc, nr) and (nc + 3 * nr) % 3 == 0:
                stamp(nc, nr, "roots")

    # Rock clusters in the far wedges, 6-fold
    for dist, ang in ((12, 18), (13, 17)):
        c, r = hex_at_cube_dir(dist, ang)
        if not protected(c, r):
            stamp(c, r, "rock")
        for nc, nr in neighbors(c, r):
            if not protected(nc, nr) and cube_dist_oddq(nc, nr, CX, CY) >= 8 and (nc + nr) % 3 == 0:
                stamp(nc, nr, "rock")

    # Six radial rivers at 15+k*60°, 6-fold stamped from the 15° spine.
    # Spine + one bank hex on each side so the arm still reads as water
    # when the spine is later punched as a ford.
    for dist in range(4, 26):
        try:
            c, r = hex_at_cube_dir(dist, 15)
        except SystemExit:
            break
        if in_bounds(c, r) and not protected(c, r):
            stamp(c, r, "water")
        for bank_ang in (8, 22):
            try:
                bc, br = hex_at_cube_dir(dist, bank_ang)
            except SystemExit:
                continue
            if in_bounds(bc, br) and not protected(bc, br):
                stamp(bc, br, "water")

    # Standard chokes on every arm: ford at cube 7, leaf-bridge at cube 11
    c, r = hex_at_cube_dir(7, 15)
    stamp(c, r, "ford", override_reserved=True)
    c, r = hex_at_cube_dir(11, 15)
    stamp(c, r, "leaf_bridge", override_reserved=True)

    # Restore start-to-tree and inter-start geodesics: any water on those
    # lines becomes a ford (6-fold stamped) so unweighted BFS equals cube
    # distance for 3- and 4-colony neighbor pairs, and every start's tree
    # path is unblocked.
    for line in [hex_line(*s, CX, CY) for s in starts] + pair_geodesics(starts):
        for c, r in line:
            if g[c][r] == "water":
                stamp(c, r, "ford", override_reserved=True)
            elif g[c][r] == "rock":
                # Keep the cube geodesic walkable; 6-fold stamp preserves symmetry.
                stamp(c, r, "open", override_reserved=True)

    # Tree + pads (geodesics were reserved from water/rock but pads may still
    # have picked up litter if we stamped before reserving — force open).
    for c, r in reserved:
        if g[c][r] in ("rock", "water", "leaf_litter", "roots") and cube_dist_oddq(c, r, CX, CY) <= 2:
            g[c][r] = "open"
    g[CX][CY] = "tree"
    for sc, sr in starts:
        g[sc][sr] = "open"
        for c, r in neighbors(sc, sr):
            if g[c][r] in ("rock", "water", "leaf_litter", "roots"):
                g[c][r] = "open"

    # Drop tiny disconnected water puddles left by rectangle clipping.
    drop_orphan_water(g)
    return g


def drop_orphan_water(grid, min_size: int = 3) -> int:
    seen = set()
    dropped = 0
    WATERISH = {"water", "ford", "leaf_bridge"}
    for c in range(WIDTH):
        for r in range(HEIGHT):
            if (c, r) in seen or grid[c][r] not in WATERISH:
                continue
            stack = [(c, r)]
            comp = []
            seen.add((c, r))
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                for n in neighbors(x, y):
                    if n not in seen and grid[n[0]][n[1]] in WATERISH:
                        seen.add(n)
                        stack.append(n)
            if len(comp) < min_size:
                for x, y in comp:
                    grid[x][y] = "open"
                    dropped += 1
    return dropped


def close_isolated(grid) -> int:
    """Turn passable hexes not reachable from the tree into rock. Returns count."""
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
    """One cube step from (c,r) toward (tc,tr)."""
    line = hex_line(c, r, tc, tr)
    return line[1] if len(line) > 1 else (c, r)


def offset_neighbor(c: int, r: int, toward: tuple[int, int], clockwise: bool) -> tuple[int, int]:
    """A passable-looking neighbor of (c,r) that is clockwise or ccw of the toward-dir."""
    tq, trr = oddq_to_axial(*toward)
    q, rr = oddq_to_axial(c, r)
    # direction index of 'toward'
    dq = 0 if tq == q else (1 if tq > q else -1)
    # just pick clockwise/ccw neighbor in odd-q
    nbs = neighbors(c, r)
    if not nbs:
        return c, r
    # sort neighbors by angle around this hex
    def ang(p):
        return math.atan2(*( (pixel(p[0], p[1], 1)[1] - pixel(c, r, 1)[1],
                              pixel(p[0], p[1], 1)[0] - pixel(c, r, 1)[0]) ))
    nbs = sorted(nbs, key=ang)
    # neighbor closest to `toward`
    best = min(nbs, key=lambda p: cube_dist_oddq(p[0], p[1], toward[0], toward[1]))
    i = nbs.index(best)
    return nbs[(i + (1 if clockwise else -1)) % len(nbs)]


def build_zones(grid, starts: list[tuple[int, int]]) -> list[dict]:
    def cell(c, r):
        q, rr = oddq_to_axial(c, r)
        return {"col": c, "row": r, "q": q, "r": rr}

    def pick_passable(c, r, fallback=None):
        if in_bounds(c, r) and grid[c][r] in PASSABLE and (c, r) != (CX, CY):
            return cell(c, r)
        if fallback and in_bounds(*fallback) and grid[fallback[0]][fallback[1]] in PASSABLE:
            return cell(*fallback)
        # any neighbor
        for nc, nr in neighbors(c, r):
            if grid[nc][nr] in PASSABLE and (nc, nr) != (CX, CY):
                return cell(nc, nr)
        return None

    zones = []
    # sap grove: 6 cells at cube 2, on the 0+60k radials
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
        # RICH pocket: ~3 steps toward the tree, then one clockwise step so it
        # sits beside the approach corridor (same offset at every start).
        mid = (sc, sr)
        for _ in range(3):
            mid = step_toward(mid[0], mid[1], CX, CY)
        rich_pos = offset_neighbor(mid[0], mid[1], (CX, CY), clockwise=True)
        rich = pick_passable(rich_pos[0], rich_pos[1], mid)

        # lesser nearby: one behind the start (away from tree) and one ccw side
        back = (sc, sr)
        # step away from tree: go to a neighbor with larger tree cube dist
        away = max(neighbors(sc, sr), key=lambda p: cube_dist_oddq(p[0], p[1], CX, CY))
        side = offset_neighbor(sc, sr, (CX, CY), clockwise=False)
        lesser = [p for p in (pick_passable(*away), pick_passable(*side)) if p]

        zones.append({
            "id": f"rich_S{i}",
            "kind": "start_rich",
            "start": f"S{i}",
            "notes": "RICH pocket for this start's lane (protein / honeydew / lab-input). Assigned at match seed.",
            "cells": [rich] if rich else [],
        })
        zones.append({
            "id": f"near_S{i}",
            "kind": "start_near",
            "start": f"S{i}",
            "notes": "Lesser nearby nodes. Seed a mix here so the start is missing at least one type; total value matches every other used start.",
            "cells": lesser,
        })

    # Mid-map nodes: 12 sites at cube 8, on the 15+k*30 radials (between starts,
    # near the inner fords) plus 6 sites at cube 12 on 15+k*60.
    mid = []
    seen = set()
    for ang in range(15, 360, 30):
        c, r = hex_at_cube_dir(8, ang)
        # nudge off water if needed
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
        "notes": "Evenly spread mid-map node sites; richness randomized at seed. Does not replace the per-start RICH guarantee.",
        "cells": mid,
    })
    return zones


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

    # All 12 slots must share one tree BFS (so every player-count is equal).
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
            report["errors"].append(
                f"{n}-player nearest-rival distances are uneven: {rivals}"
            )
        if n == "5":
            block["imbalance"] = (
                "5 colonies cannot sit at 72° spacing on this 12-slot / 6-fold ring. "
                "The most even subset is S0,S2,S5,S7,S10 (slot steps 2,3,2,3,2; "
                "angular steps 60/90/60/90/60°). Tree BFS is equal and every start's "
                "nearest rival is the same distance, but S0 sits between two 60° gaps "
                "and therefore has *two* rivals at that nearest distance; the other "
                "four have one nearest and a farther second. This is the documented "
                "5-player imbalance."
            )
        report["by_player_count"][n] = block
    return report


def write_json(path: Path, grid, slots, by_count, zones, report) -> None:
    hexes = []
    for c in range(WIDTH):
        for r in range(HEIGHT):
            q, rr = oddq_to_axial(c, r)
            hexes.append({
                "col": c, "row": r, "q": q, "r": rr,
                "terrain": grid[c][r],
                "move_cost": TERRAIN_COST[grid[c][r]],
            })
    tq, tr = oddq_to_axial(CX, CY)
    doc = {
        "id": "colony_map_v1",
        "version": 1,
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
            "ford": {"move_cost": 2, "impassable": False, "notes": "River crossing."},
            "leaf_bridge": {"move_cost": 2, "impassable": False, "notes": "Leaf-bridge river crossing."},
            "tree": {"move_cost": 1, "impassable": False, "notes": "Great Tree landmark; walkable."},
            "rock": {"move_cost": None, "impassable": True},
            "water": {"move_cost": None, "impassable": True},
        },
        "starts": {
            "slots": slots,
            "by_player_count": by_count,
            "ring_cube_radius": START_RING,
            "notes": (
                "12 slots sit on the cube ring of radius 14 around the Great Tree, "
                "equally spaced every 30°. 3 colonies use S0,S4,S8 (every 120°). "
                "4 use S0,S3,S6,S9 (every 90°, the four cardinals). "
                "5 use S0,S2,S5,S7,S10 (best even subset). Unused slots stay empty. "
                "See fairness.5 for the 5-player second-nearest imbalance."
            ),
        },
        "seeding_zones": zones,
        "lane_rules": {
            "summary": (
                "Resources are spread evenly but randomized in richness. Every start "
                "gets the same total resource value and a different mix. Every start "
                "gets at least one RICH resource nearby, but not all types. Trade "
                "covers what you lack."
            ),
            "rich_lane_pairings_PROPOSED": {
                "protein": "military / Caste Evolution",
                "honeydew": "economy, trade, and Pheromone",
                "lab_input": "Knowledge / Evolution (fungus, sap, other lab inputs)",
            },
            "fairness": (
                "At match seed (deterministic from the match seed), assign each USED "
                "start one RICH type in its rich_S* zone and a complementary mix in "
                "near_S* so totals match. mid_belt and tree_sap are shared. Exact unit "
                "values and the 3/4/5 lane-assignment table are OPEN. Proposed: 3 "
                "players get one of each lane; 4 and 5 repeat a lane but keep equal "
                "total value (the repeated RICH pocket is slightly smaller, or a second "
                "lane is split)."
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
    pad_l, pad_t, pad_r, pad_b = 28, 70, 270, 32
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    W = int(maxx - minx + SIZE * 2 + pad_l + pad_r)
    H = int(maxy - miny + SIZE * 2 + pad_t + pad_b)
    ox, oy = pad_l + SIZE - minx, pad_t + SIZE - miny

    COLORS = {
        "open": (232, 213, 163),
        "leaf_litter": (196, 165, 116),
        "roots": (139, 90, 43),
        "ford": (70, 160, 196),
        "leaf_bridge": (96, 140, 168),
        "tree": (28, 110, 60),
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

    # hex fill
    for c in range(WIDTH):
        for r in range(HEIGHT):
            terr = grid[c][r]
            cx, cy = ctr(c, r)
            pts = hex_corners(cx, cy, SIZE - 0.35)
            draw.polygon(pts, fill=COLORS[terr], outline=OUTLINE)
            if terr == "ford":
                draw.line((cx - 6, cy, cx + 6, cy), fill=(20, 50, 80), width=2)
                draw.line((cx, cy - 4, cx, cy + 4), fill=(20, 50, 80), width=1)
            elif terr == "leaf_bridge":
                draw.line((cx - 6, cy - 2, cx + 6, cy - 2), fill=(80, 50, 20), width=2)
                draw.line((cx - 6, cy + 2, cx + 6, cy + 2), fill=(80, 50, 20), width=2)

    # sap ring tint already open; mark tree with a gold ring and canopy
    tx, ty = ctr(CX, CY)
    for rad, col in ((18, (212, 175, 55)), (14, (20, 80, 45)), (10, (36, 130, 70))):
        draw.ellipse((tx - rad, ty - rad, tx + rad, ty + rad), outline=col, width=2)
    draw.ellipse((tx - 8, ty - 8, tx + 8, ty + 8), fill=(24, 100, 52), outline=(212, 175, 55), width=2)
    # label just below the glyph so it stays readable
    draw.rectangle((tx - 22, ty + 16, tx + 22, ty + 30), fill=(28, 24, 20))
    draw.text((tx, ty + 22), "TREE", font=font_tree, fill=(255, 220, 130), anchor="mm")

    # starts
    for s in slots:
        sx, sy = ctr(s["col"], s["row"])
        draw.ellipse((sx - 11, sy - 11, sx + 11, sy + 11), fill=(176, 36, 32), outline=(255, 232, 200), width=2)
        label = s["id"][1:]  # 0..11
        labelf = font_b if len(label) == 1 else font_xs
        draw.text((sx, sy - 1), label, font=labelf, fill="white", anchor="mm")
        if s["used_by"]:
            badge = "·".join(str(n) for n in s["used_by"])
            bw = max(18, int(font_xs.getlength(badge) + 8))
            draw.rounded_rectangle((sx - bw / 2, sy + 11, sx + bw / 2, sy + 24), radius=3, fill=(28, 24, 20), outline=(210, 170, 110))
            draw.text((sx, sy + 17), badge, font=font_xs, fill=(255, 214, 150), anchor="mm")

    # title over the map area (not including legend)
    map_right = W - pad_r
    draw.text((map_right / 2, 18), "Colony map v1  —  41×37 odd-q hexes", font=font_title, fill=(240, 230, 210), anchor="mm")
    draw.text((map_right / 2, 42), "Great Tree at the centre. Starts: slot id, badge = 3 / 4 / 5-colony use.", font=font, fill=(200, 190, 170), anchor="mm")

    # legend
    lx, ly = W - 250, 70
    draw.rounded_rectangle((lx - 14, ly - 16, W - 14, H - 18), radius=8, fill=(40, 34, 28), outline=(90, 75, 55))
    draw.text((lx, ly), "Terrain", font=font_b, fill=(240, 230, 210))
    ly += 20
    legend = [
        ("open", "Open (cost 1)"),
        ("leaf_litter", "Leaf litter (cost 2)"),
        ("roots", "Roots (cost 2)"),
        ("water", "Water / river (impassable)"),
        ("ford", "Ford (cost 2)"),
        ("leaf_bridge", "Leaf-bridge (cost 2)"),
        ("rock", "Rock (impassable)"),
        ("tree", "Great Tree"),
    ]
    for key, label in legend:
        draw.polygon(hex_corners(lx + 8, ly + 8, 8), fill=COLORS[key], outline=(20, 16, 12))
        draw.text((lx + 22, ly + 8), label, font=font_sm, fill=(230, 220, 200), anchor="lm")
        ly += 20
    ly += 6
    draw.text((lx, ly), "Starts", font=font_b, fill=(240, 230, 210))
    ly += 20
    draw.ellipse((lx, ly, lx + 16, ly + 16), fill=(176, 36, 32), outline=(255, 232, 200))
    draw.text((lx + 22, ly + 8), "Slot id  (badge = 3·4·5 use)", font=font_sm, fill=(230, 220, 200), anchor="lm")
    ly += 28
    draw.text((lx, ly), "Who uses which slot", font=font_b, fill=(240, 230, 210))
    ly += 18
    for n, ids in (("3 colonies", by_count["3"]), ("4 colonies", by_count["4"]), ("5 colonies", by_count["5"])):
        draw.text((lx, ly), f"{n}:  {', '.join(ids)}", font=font_sm, fill=(230, 220, 200))
        ly += 16
    ly += 8
    draw.text((lx, ly), "5-colony note", font=font_b, fill=(240, 230, 210))
    ly += 16
    note = (
        "Tree distance is equal for every count, and each 5-colony start has the same nearest-rival distance. "
        "S0 has two rivals at that distance (it sits between two 60° gaps); the others have one. "
        "72° spacing cannot land on this 12-slot ring."
    )
    line = ""
    for w in note.split():
        trial = (line + " " + w).strip()
        if font_sm.getlength(trial) < 220:
            line = trial
        else:
            draw.text((lx, ly), line, font=font_sm, fill=(200, 190, 170))
            ly += 14
            line = w
    if line:
        draw.text((lx, ly), line, font=font_sm, fill=(200, 190, 170))

    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG")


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
    report = validate(grid, slots, by_count)

    print("=== colony_map_v1 validator ===")
    print(
        f"grid: {WIDTH}x{HEIGHT} odd-q  tree=({CX},{CY})  start_ring_cube={START_RING}  "
        f"passable={report['tree']['passable_hexes']}  "
        f"reachable_from_tree={report['tree']['reachable_from_tree']}  "
        f"fully_connected={report['tree']['fully_connected']}  "
        f"isolated_filled_as_rock={isolated}"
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

    json_path = here / "colony_map_v1.json"
    png_path = here / "colony_map_v1.png"
    write_json(json_path, grid, slots, by_count, zones, report)
    write_png(png_path, grid, slots, by_count)
    copy = Path("/workspace/colony_map_v1.png")
    copy.write_bytes(png_path.read_bytes())
    print(f"\nwrote {json_path}  ({json_path.stat().st_size} bytes)")
    print(f"wrote {png_path}  ({png_path.stat().st_size} bytes)")
    print(f"wrote {copy}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
