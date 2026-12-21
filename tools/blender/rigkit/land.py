"""
The land rig and its lease, part by part, for the rig kit (build.py).

Sizes for the rig floor and mast come from the rig's block in
src/data/rig/kit.json, so the parts the game moves (top drive, block, pipe,
slips; src/render/rig.ts) still line up. Everything else is laid out here, in
metres, the way a Canadian land rig sits on its lease:

          -z  catwalk and pipe racks, V-door
                         |
   mud tanks, pumps  --  rig  --  accumulator, choke manifold, shacks
   gen sets, fuel        |
          +z  doghouse (the driller's seat, the camera)

Every function takes the two builders: `lm` for broad surfaces (lightmap)
and `vl` for thin steel (vertex light). Fictional names only; no logos.
"""

from __future__ import annotations

import math

from geo import Builder


class Rig:
    """The numbers every part needs, worked out once from kit.json's rig block."""

    def __init__(self, spec: dict) -> None:
        self.s = spec
        self.floor_half = spec["floorHalf"]
        self.floor_h = spec["floorHeight"]
        self.ground = -self.floor_h
        self.mast_h = spec["mastHeight"]
        self.base_half = spec["mastBaseHalf"]
        self.top_half = spec["mastTopHalf"]
        self.panel = spec["mastPanel"]
        self.board_y = spec["rackingBoardY"]
        self.rail_z = spec["guideRailZ"]
        # Bigger rigs: more rams in the BOP stack, more mud pumps and gen sets.
        self.bop_rams = spec.get("bopRams", 2)
        self.mud_pumps = spec.get("mudPumps", 2)
        self.gen_sets = spec.get("genSets", 2)
        # How far the V-door ramp runs out to the catwalk: longer on a high floor.
        self.ramp_run = spec.get("rampRun", 11.0)
        # Offshore: steel deck underfoot, and no lease round it (afloat.py).
        self.afloat = spec.get("afloat", False)

    def half_at(self, y: float) -> float:
        return self.base_half + (self.top_half - self.base_half) * (y / self.mast_h)

    def corner(self, i: int, y: float) -> tuple[float, float, float]:
        """Mast leg i at height y. 0 front left, 1 front right (doghouse side, +z), 2 back right, 3 back left (V-door, -z)."""
        h = self.half_at(y)
        sx = -1 if i in (0, 3) else 1
        sz = 1 if i < 2 else -1
        return (sx * h, y, sz * h)


# ---------------------------------------------------------------------------
# Mast


def mast(r: Rig, lm: Builder, vl: Builder) -> None:
    H = r.mast_h
    # Legs: wide-flange beams, their flanges facing out.
    for i in range(4):
        a, b = r.corner(i, 0.25), r.corner(i, H)
        vl.ibeam(a, b, 0.26, 0.22, "derrick", up=(a[0], 0, a[2]))
        # Shoe and pin at the floor.
        lm.box(0.55, 0.25, 0.55, a[0], 0.125, a[2], "derrick")
        vl.pipe((a[0] - 0.32, 0.18, a[2]), (a[0] + 0.32, 0.18, a[2]), 0.06, "steel")
    levels = int(H // r.panel)
    ys = [k * r.panel for k in range(levels + 1)]
    if H - ys[-1] > 0.5:
        ys.append(H)
    for k in range(1, len(ys)):
        y0, y1 = ys[k - 1], ys[k]
        for i in range(4):
            j = (i + 1) % 4
            vl.angle(r.corner(i, y1), r.corner(j, y1), 0.1, "derrick")
            front = i == 0  # the face toward the doghouse stays open for the driller's view
            vdoor = i == 2 and y1 <= r.board_y - 1.5  # the V-door side is open where pipe comes in
            if front or vdoor:
                continue
            # A Warren pattern: one diagonal per panel, alternating, plus a
            # light secondary brace across the panel's middle.
            if k % 2:
                vl.angle(r.corner(i, y0), r.corner(j, y1), 0.075, "derrick")
            else:
                vl.angle(r.corner(j, y0), r.corner(i, y1), 0.075, "derrick")
            ym = (y0 + y1) / 2
            vl.angle(r.corner(i, ym), r.corner(j, ym), 0.06, "derrick")
    # The front face gets two K-braces high up, above the top drive's travel.
    for y in (H - r.panel * 1.5, H - r.panel * 0.5):
        a, b = r.corner(0, y), r.corner(1, y)
        mid = (0.0, y + r.panel * 0.5, a[2] * 0.985)
        vl.angle(a, mid, 0.075, "derrick")
        vl.angle(b, mid, 0.075, "derrick")
    # Plan bracing across the mast every other panel (keeps the rails clear).
    for y in ys[2::2]:
        if y > H - 0.5:
            continue
        vl.angle(r.corner(3, y), (0.0, y, r.corner(3, y)[2] * 0.3), 0.06, "derrick")
        vl.angle(r.corner(2, y), (0.0, y, r.corner(2, y)[2] * 0.3), 0.06, "derrick")

    # Top drive guide rails (the game's top drive rides on them), braced back to the V-door legs.
    for x in (-0.42, 0.42):
        vl.sweep([(-0.06, -0.09), (0.06, -0.09), (0.06, 0.09), (-0.06, 0.09)], (x, 2.2, r.rail_z), (x, H - 1.6, r.rail_z), "steel")
    for y in ys[1:]:
        if y > H - 1.6 or y < 2.2:
            continue
        c = r.corner(3, y)
        d = r.corner(2, y)
        vl.tube((-0.42, y, r.rail_z - 0.09), (c[0] * 0.6, y, c[2]), 0.06, "steel")
        vl.tube((0.42, y, r.rail_z - 0.09), (d[0] * 0.6, y, d[2]), 0.06, "steel")
        vl.tube((-0.42, y, r.rail_z - 0.09), (0.42, y, r.rail_z - 0.09), 0.05, "steel")

    crown(r, lm, vl)
    racking_board(r, lm, vl)
    # Ladder with its safety cage up the left (V-door side) leg, a rest
    # platform every 9 m, up to the racking board and on to the crown.
    lx, lz = r.corner(3, 0)[0] - 0.55, r.corner(3, 0)[2] + 0.2
    vl.ladder(lx, 0.0, r.board_y + 1.2, lz, math.pi / 2, "rail")
    # The upper ladder follows the leg's lean in short straight flights.
    y = r.board_y + 1.2
    while y < H - 0.3:
        y1 = min(H + 0.2, y + 4.5)
        c0, c1 = r.corner(3, y), r.corner(3, y1)
        vl.ladder((c0[0] + c1[0]) / 2 - 0.5, y, y1, (c0[2] + c1[2]) / 2 + 0.2, math.pi / 2, "rail", cage=y1 - y > 3)
        y = y1
    for yp in [9.0 * k for k in range(1, int(H // 9.0) + 1)]:
        if yp < H - 2 and abs(yp - r.board_y) > 2:
            c = r.corner(3, yp)
            lm.box(1.0, 0.06, 1.0, c[0] - 0.55, yp, c[2] + 0.2, "grating")
            vl.handrail([(c[0] - 1.05, yp, c[2] - 0.3), (c[0] - 1.05, yp, c[2] + 0.7), (c[0] - 0.05, yp, c[2] + 0.7)], "rail")

    # Floodlight fixtures on the legs, where render.json's floods are.
    for p in r.s["floods"]:
        lm.box(0.5, 0.36, 0.3, p["x"], p["y"], p["z"], "steelDark")
        vl.tube((p["x"], p["y"] - 0.18, p["z"]), (p["x"] * 0.96, p["y"] - 0.5, p["z"] * 0.96), 0.05, "steel")

    # Standpipe up the front right leg, the gooseneck at the top.
    c0, c1 = r.corner(1, 0.4), r.corner(1, r.s["standpipeTop"])
    off = (0.28, 0, 0.0)
    a = (c0[0] + off[0], 0.4, c0[2])
    b = (c1[0] + off[0], c1[1], c1[2])
    vl.pipe(a, b, 0.07, "steel")
    for t in (0.2, 0.45, 0.7, 0.95):
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
        vl.tube(p, (p[0] - 0.28, p[1], p[2]), 0.05, "steel")
    g = [b, (b[0], b[1] + 0.45, b[2] - 0.1), (b[0] - 0.25, b[1] + 0.6, b[2] - 0.35), (b[0] - 0.4, b[1] + 0.35, b[2] - 0.55)]
    vl.path(g, 0.07, "steel")

    if r.afloat:
        return  # no guys or escape line anchors on a deck
    # Guy lines from the racking board and the crown to four anchors on the pad.
    for (gx, gz) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        anchor = (gx * 22.0, r.ground + 0.4, gz * 22.0)
        for y in (r.board_y, H - 1.0):
            c = r.corner({(-1, 1): 0, (1, 1): 1, (1, -1): 2, (-1, -1): 3}[(gx, gz)], y)
            vl.hose(c, anchor, 0.25, 0.012, "dark", steps=6)
        lm.box(0.6, 0.5, 0.6, anchor[0], r.ground + 0.25, anchor[2], "steelDark")
    # The derrickhand's escape line (the "geronimo") from the board out past the catwalk.
    vl.hose((-r.half_at(r.board_y) - 0.6, r.board_y + 1.8, -r.half_at(r.board_y) - 0.3), (-6.0, r.ground + 0.8, -34.0), 1.0, 0.012, "dark", steps=10)
    lm.box(0.8, 0.8, 0.8, -6.0, r.ground + 0.4, -34.0, "steelDark")


def crown(r: Rig, lm: Builder, vl: Builder) -> None:
    H = r.mast_h
    t = r.top_half + 0.45
    # Water table: the deck on top of the mast.
    lm.box(t * 2, 0.22, t * 2, 0, H + 0.11, 0, "derrick")
    lm.box(t * 2 + 0.6, 0.05, t * 2 + 0.6, 0, H + 0.245, 0, "grating")
    # Crown block: a frame with five sheaves side by side, and the fast-line sheave.
    lm.box(1.6, 0.35, 1.1, 0, H + 0.45, 0, "steel")
    for k in range(5):
        x = -0.6 + k * 0.3
        lm.cylinder(0.42, 0.12, x, H + 0.95, 0, "steel", axis="x", n=20)
        vl.torus(0.42, 0.02, x, H + 0.95, 0, "steelDark", axis="x", n=20, m=4)
    vl.pipe((-0.8, H + 0.95, 0), (0.8, H + 0.95, 0), 0.06, "chrome")
    for x in (-0.82, 0.82):
        lm.box(0.08, 0.95, 1.0, x, H + 0.85, 0, "steel")
    # Sheave guards and the gin pole (an A-frame for lifting the crown).
    for x in (-0.9, 0.9):
        vl.ibeam((x, H + 0.25, -0.9), (x * 0.3, H + 3.2, 0.0), 0.12, 0.1, "derrick")
        vl.ibeam((x, H + 0.25, 0.9), (x * 0.3, H + 3.2, 0.0), 0.12, 0.1, "derrick")
    vl.tube((-0.3, H + 3.2, 0), (0.3, H + 3.2, 0), 0.12, "derrick")
    lm.box(0.4, 0.3, 0.4, 0, H + 3.0, 0, "steel")
    # Crown handrail.
    s = t + 0.28
    vl.handrail([(-s, H + 0.27, -s), (s, H + 0.27, -s), (s, H + 0.27, s), (-s, H + 0.27, s), (-s, H + 0.27, -s)], "rail", post_every=1.2, toe="rail")
    # Aircraft warning light.
    vl.pipe((s, H + 0.27, s), (s, H + 2.2, s), 0.03, "steel")
    lm.box(0.18, 0.18, 0.18, s, H + 2.3, s, "red")


def racking_board(r: Rig, lm: Builder, vl: Builder) -> None:
    """The monkeyboard on the V-door side: a walkway round the mast, the
    fingers the stands lean into, and the derrickhand's stand."""
    y = r.board_y
    h = r.half_at(y)
    out = 2.6  # how far the board reaches out past the V-door face
    z0 = -h
    z1 = -h - out
    # Belly board walkway inside the V-door face, the fingerboard frame outside it.
    lm.box(2 * h + 1.2, 0.06, 0.8, 0, y, z0 + 0.1, "grating")
    vl.ibeam((-h - 0.6, y - 0.12, z0), (-h - 0.6, y - 0.12, z1), 0.16, 0.1, "derrick")
    vl.ibeam((h + 0.6, y - 0.12, z0), (h + 0.6, y - 0.12, z1), 0.16, 0.1, "derrick")
    vl.ibeam((-h - 0.6, y - 0.12, z1), (h + 0.6, y - 0.12, z1), 0.16, 0.1, "derrick")
    # Fingers: bars from the outer beam back toward the mast, a gap for the
    # derrickhand to walk out to the well centre.
    n = 9
    for k in range(n + 1):
        x = -h - 0.5 + k * (2 * h + 1.0) / n
        if abs(x) < 0.45:
            continue
        vl.tube((x, y - 0.02, z1), (x, y - 0.02, z0 - 0.15), 0.06, "derrick")
    lm.box(0.75, 0.06, out - 0.4, 0, y, (z0 + z1) / 2 - 0.2, "grating")
    vl.handrail([(-h - 0.6, y, z1), (-0.4, y, z1)], "rail", heights=(0.55, 1.1))
    vl.handrail([(0.4, y, z1), (h + 0.6, y, z1)], "rail", heights=(0.55, 1.1))
    vl.handrail([(-0.38, y, z0 - 0.2), (-0.38, y, z1 + 0.25)], "rail", heights=(0.55, 1.1))
    vl.handrail([(0.38, y, z0 - 0.2), (0.38, y, z1 + 0.25)], "rail", heights=(0.55, 1.1))
    # Struts from the board back up to the mast.
    for x in (-h - 0.6, h + 0.6):
        c = r.corner(3 if x < 0 else 2, y + 2.6)
        vl.tube((x, y - 0.1, z1), c, 0.08, "derrick")
    # Stands racked in the fingers, their feet on the setback below.
    racked_stands(r, lm, vl, y, h, z0, z1)


def racked_stands(r: Rig, lm: Builder, vl: Builder, y: float, h: float, z0: float, z1: float) -> None:
    """Drill pipe stands leaning from the setback up into the fingers (left
    side full, right side half), with tool joints at the top."""
    top_z = (z0 + z1) / 2 + 0.1
    # Spaced wider than real fingers so the stands read as pipe, not a wall.
    for side, rows in ((-1, 4), (1, 2)):
        for row in range(rows):
            for col in range(4):
                x_top = side * (0.7 + col * 0.3)
                z_top = top_z - 0.85 + row * 0.34
                foot = (side * (1.05 + col * 0.26), 0.06, -2.4 + row * 0.26)
                topp = (x_top, y + 0.4, z_top)
                vl.pipe(foot, topp, 0.06, "pipe", n=6)
                vl.pipe((topp[0], topp[1] - 0.35, topp[2]), topp, 0.085, "chrome", n=6)


# ---------------------------------------------------------------------------
# Floor and substructure


def floor(r: Rig, lm: Builder, vl: Builder) -> None:
    h = r.floor_half
    vd = 0.95  # half-width of the V-door opening
    # Deck plate in pieces, leaving the rotary table's hole and the V-door.
    lm.slab(-h, h, -0.3, 0.0, -h + 1.4, h, "deck")
    lm.slab(-h, -vd, -0.3, 0.0, -h, -h + 1.4, "deck")
    lm.slab(vd, h, -0.3, 0.0, -h, -h + 1.4, "deck")
    # Rotary table housing and master bushing (the turning table is the game's).
    lm.box(2.0, 0.22, 2.0, 0, 0.11, 0, "steelDark")
    vl.torus(0.82, 0.05, 0, 0.2, 0, "steel", n=24, m=4)
    # Hazard stripes round the V-door opening and the deck edge at the stairs.
    lm.box(2 * vd, 0.12, 0.08, 0, 0.06, -h + 0.02, "hazard")
    lm.box(0.08, 0.12, 1.4, -vd, 0.06, -h + 0.7, "hazard")
    lm.box(0.08, 0.12, 1.4, vd, 0.06, -h + 0.7, "hazard")
    # Kick plates and handrails round the open edges.
    vl.handrail([(-vd, 0.0, -h + 0.04), (-h + 0.04, 0.0, -h + 0.04), (-h + 0.04, 0.0, h - 0.04), (-1.5, 0.0, h - 0.04)], "rail", toe="rail")
    vl.handrail([(vd, 0.0, -h + 0.04), (h - 0.04, 0.0, -h + 0.04), (h - 0.04, 0.0, h - 1.6)], "rail", toe="rail")
    vl.handrail([(1.5, 0.0, h - 0.04), (h - 1.4, 0.0, h - 0.04)], "rail", toe="rail")
    # Mousehole and rathole: short pipes through the floor.
    for (x, z, rr) in ((1.3, -1.2, 0.17), (-1.5, 1.6, 0.2)):
        vl.pipe((x, -3.6, z), (x, 0.12, z), rr, "steelDark")
        vl.torus(rr + 0.04, 0.03, x, 0.12, z, "steel", n=14, m=4)
    # The manual tongs and their counterweight lines are the game's
    # (createFloorTools in src/render/rotary.ts): they swing in to the pipe at each connection.
    # Tugger winches (air hoists) and their lines.
    for (x, z) in ((-3.6, -3.4), (3.4, -3.6)):
        lm.box(0.7, 0.55, 0.5, x, 0.28, z, "red")
        lm.cylinder(0.18, 0.45, x, 0.4, z, "steelDark", axis="x")
        vl.pipe((x, 0.58, z), (x * 0.15, r.board_y + 1.0, -r.half_at(r.board_y)), 0.008, "dark")
    # Drawworks on the right of the floor: skid, drum and guard, the AC
    # motors with their blowers, the disc brake.
    dx, dz = 3.95, 1.0
    lm.slab(dx - 0.95, dx + 0.95, 0.0, 0.18, dz - 1.8, dz + 2.1, "steelDark")
    lm.cylinder(0.48, 1.7, dx, 0.95, dz, "dark", axis="z", n=24)
    vl.torus(0.62, 0.05, dx, 0.95, dz - 0.86, "steel", axis="z", n=24, m=5)
    vl.torus(0.62, 0.05, dx, 0.95, dz + 0.86, "steel", axis="z", n=24, m=5)
    lm.slab(dx - 0.85, dx + 0.85, 0.18, 1.75, dz - 1.6, dz - 0.95, "blue")
    lm.slab(dx - 0.85, dx + 0.85, 0.18, 1.75, dz + 0.95, dz + 1.6, "blue")
    lm.slab(dx - 0.2, dx + 0.85, 1.4, 1.55, dz - 0.95, dz + 0.95, "blue")  # drum guard top, open toward the well
    lm.cylinder(0.42, 1.1, dx + 0.1, 0.65, dz + 2.15, "blue", axis="z", n=20)
    lm.box(0.5, 0.55, 0.5, dx + 0.1, 1.25, dz + 2.15, "blue")
    lm.box(0.4, 0.3, 0.4, dx + 0.1, 1.65, dz + 2.15, "steelDark")
    vl.torus(0.45, 0.04, dx, 0.95, dz - 1.68, "steelDark", axis="z", n=20, m=4)
    lm.box(0.3, 0.5, 0.18, dx - 0.35, 1.2, dz - 1.72, "red")  # brake caliper
    # The fast line from the drum up to the crown, the dead line down to its anchor.
    vl.pipe((dx - 0.45, 1.3, dz), (0.72, r.mast_h + 0.95, 0.0), 0.016, "dark", n=5)
    vl.pipe((-0.72, r.mast_h + 0.95, 0.0), (-3.85, -0.6, -0.4), 0.016, "dark", n=5)
    # Doghouse walkway from the floor to the driller's cabin (the cabin itself is the game's).
    # 1.4 m wide, under the driller's seat (x 1.0), rails on both sides.
    lm.slab(0.3, 1.7, -0.3, 0.0, h, h + r.s["doghouseGap"], "grating")
    for x in (0.3, 1.7):
        vl.handrail([(x, 0.0, h), (x, 0.0, h + r.s["doghouseGap"])], "rail", toe="rail")
    # Odds and ends on the floor: a tool box, the pipe dope bucket, a hose reel.
    lm.box(0.9, 0.5, 0.45, -3.9, 0.25, 3.6, "red")
    lm.cylinder(0.16, 0.35, -0.9, 0.17, 1.6, "orange")
    lm.cylinder(0.35, 0.3, -4.3, 0.6, -1.5, "steel", axis="x")
    vl.torus(0.27, 0.05, -4.3, 0.6, -1.5, "hose", axis="x", n=16, m=4)
    # Floor beams seen from below, and the bell nipple and flowline under the table.
    for z in (-3.0, -1.0, 1.0, 3.0):
        vl.ibeam((-h + 1.6, -0.45, z), (h - 1.6, -0.45, z), 0.3, 0.16, "steel")
    vl.pipe((0, -1.0, 0), (0, -0.35, 0), 0.32, "steel")
    vl.path([(0.0, -0.75, 0.0), (-2.0, -0.9, 0.6), (-h - 0.4, -1.2, 1.2), (-9.0, r.ground + 3.3, 1.4)], 0.13, "steel")


def stairs(r: Rig, lm: Builder, vl: Builder) -> None:
    """The crew's stairway from the pad up to the floor, down the left side
    (the mud tanks' side) toward the V-door: flights at about 40 degrees with
    a landing every 3.6 m or so of rise, treads of grating, rails both sides."""
    h = r.floor_half
    rise_total = r.floor_h
    flights = max(1, math.ceil(rise_total / 3.6))
    rise = rise_total / flights
    run = rise / math.tan(math.radians(40))
    x0, x1 = -h - 1.1, -h - 0.1  # the stair's width, just outside the floor's edge
    z = h - 1.0  # top of the stair, near the floor's back corner
    y = 0.0
    lm.slab(x0, x1, -0.06, 0.0, z - 0.2, z + 0.8, "grating")  # top landing
    for f in range(flights):
        za, zb = z, z - run
        ya, yb = y, y - rise
        steps = max(2, round(rise / 0.2))
        for k in range(steps):
            t = (k + 0.5) / steps
            lm.box(x1 - x0, 0.04, run / steps + 0.04, (x0 + x1) / 2, ya + (yb - ya) * t, za + (zb - za) * t, "grating")
        for x in (x0, x1):
            vl.sweep([(-0.03, -0.12), (0.03, -0.12), (0.03, 0.12), (-0.03, 0.12)], (x, ya, za), (x, yb, zb), "steel")
            vl.handrail([(x, ya, za), (x, yb, zb)], "rail", heights=(0.9,), post_every=1.4)
        # A post under the low end, down to the pad (or the next landing).
        z, y = zb, yb
        if f < flights - 1:
            lm.slab(x0, x1, y - 0.06, y, z - 1.0, z, "grating")
            vl.handrail([(x0, y, z), (x0, y, z - 1.0), (x1, y, z - 1.0)], "rail")
            for x in (x0, x1):
                vl.ibeam((x, r.ground + 0.1, z - 0.5), (x, y - 0.08, z - 0.5), 0.14, 0.14, "steel", up=(1, 0, 0))
            z -= 1.0
    lm.slab(x0 - 0.2, x1 + 0.2, r.ground, r.ground + 0.05, z - 1.0, z + 0.2, "steelDark")  # foot pad


def substructure(r: Rig, lm: Builder, vl: Builder) -> None:
    """Box-on-box substructure: two side boxes of I-beams with X bracing,
    spreaders between them, the BOP stack and the cellar in the middle."""
    h = r.floor_half
    g = r.ground
    top = -0.3
    zs = [-h - 0.5 + k * (2 * h + 1.0) / 5 for k in range(6)]
    for sx in (-1, 1):
        xo, xi = sx * h, sx * (h - 1.8)
        for x in (xo, xi):
            vl.ibeam((x, g + 0.2, zs[0]), (x, g + 0.2, zs[-1]), 0.4, 0.2, "steel")
            vl.ibeam((x, top - 0.2, zs[0]), (x, top - 0.2, zs[-1]), 0.4, 0.2, "steel")
            for z in zs:
                vl.ibeam((x, g + 0.4, z), (x, top - 0.4, z), 0.3, 0.3, "steel", up=(1, 0, 0))
            # A tall substructure (the triple's, the heavy's) is braced in
            # tiers, with a belt of beams between them, so the X's stay squat.
            tiers = max(1, round((top - g) / 4.5))
            levels = [g + 0.4 + (top - 0.4 - (g + 0.4)) * t / tiers for t in range(tiers + 1)]
            for t in range(1, tiers):
                vl.ibeam((x, levels[t], zs[0]), (x, levels[t], zs[-1]), 0.3, 0.16, "steel")
            for k in range(5):
                if x == xi and k in (2,):
                    continue  # leave the BOP bay open
                a, b = zs[k], zs[k + 1]
                for t in range(tiers):
                    y0, y1 = levels[t], levels[t + 1]
                    vl.angle((x, y0, a), (x, y1, b), 0.12, "steel")
                    vl.angle((x, y0, b), (x, y1, a), 0.12, "steel")
        for z in zs:
            vl.ibeam((xo, top - 0.2, z), (xi, top - 0.2, z), 0.3, 0.16, "steel")
            vl.ibeam((xo, g + 0.2, z), (xi, g + 0.2, z), 0.3, 0.16, "steel")
        # The side box's base sits on a skid plate on the mats.
        lm.slab(min(xo, xi) - 0.15, max(xo, xi) + 0.15, g, g + 0.05, zs[0], zs[-1], "steelDark")
    # Spreaders between the boxes, back (camera side) and front, high up.
    for z in (zs[0] + 0.2, zs[-1] - 0.2):
        vl.ibeam((-h + 1.8, top - 0.6, z), (h - 1.8, top - 0.6, z), 0.45, 0.22, "steel")
    bop_stack(r, lm, vl)
    stairs(r, lm, vl)
    # Cellar: a steel ring in the pad round the wellhead.
    lm.cylinder(1.4, 0.4, 0, g - 0.05, 0, "steelDark", n=28)
    lm.cylinder(1.25, 0.42, 0, g - 0.04, 0, "dark", n=28)


def bop_stack(r: Rig, lm: Builder, vl: Builder) -> None:
    """Wellhead, double ram preventer with its operators, the drilling spool
    with choke and kill lines, and the annular on top (red, as they come)."""
    g = r.ground
    y = g + 0.15
    # Wellhead and casing bowl.
    lm.cylinder(0.32, 0.6, 0, y + 0.3, 0, "steelDark")
    lm.cylinder(0.45, 0.12, 0, y + 0.62, 0, "steel")
    y += 0.68
    # Drilling spool (mud cross) with the choke (right) and kill (left) wings.
    lm.box(0.75, 0.55, 0.75, 0, y + 0.28, 0, "red")
    for sx, mat in ((1, "steel"), (-1, "steel")):
        vl.pipe((sx * 0.38, y + 0.28, 0), (sx * 1.3, y + 0.28, 0), 0.07, mat)
        vl.valve(sx * 0.75, y + 0.28, 0, "x", 0.22, "steel", "rail")
        vl.valve(sx * 1.1, y + 0.28, 0, "x", 0.22, "red", "rail")
    # Choke line out to the manifold; kill line to the pumps' side.
    vl.path([(1.3, y + 0.28, 0), (2.4, y + 0.28, 0), (2.4, g + 0.3, 0.4), (6.0, g + 0.3, 2.2)], 0.06, "steel")
    vl.path([(-1.3, y + 0.28, 0), (-2.4, y + 0.28, 0), (-2.4, g + 0.3, -0.6), (-4.6, g + 0.3, -0.6)], 0.05, "steel")
    y += 0.56
    # Ram bodies (a double on the single, more on the bigger rigs), their
    # ram operators (bonnets) sticking out each side.
    for k in range(r.bop_rams):
        yy = y + 0.3 + k * 0.6
        lm.box(1.0, 0.55, 0.8, 0, yy, 0, "red")
        for sx in (-1, 1):
            lm.cylinder(0.24, 0.65, sx * 0.82, yy, 0, "red", axis="x")
            lm.cylinder(0.12, 0.25, sx * 1.27, yy, 0, "steel", axis="x")
            vl.torus(0.16, 0.025, sx * 1.42, yy, 0, "steelDark", axis="x", n=10, m=4)
    y += 0.6 * r.bop_rams
    # Annular preventer: a rounded body.
    lm.cylinder(0.62, 0.55, 0, y + 0.28, 0, "red", n=24)
    lm.cylinder(0.5, 0.3, 0, y + 0.7, 0, "red", n=24, r2=0.32)
    y += 0.85
    # Hydraulic hoses from the stack off to the accumulator.
    for k in range(4):
        vl.hose((0.5, g + 1.2 + k * 0.45, 0.4), (9.0, g + 0.6, -3.0 + k * 0.15), 0.6, 0.02, "hose", steps=8)


# ---------------------------------------------------------------------------
# Pipe handling: V-door ramp, catwalk, pipe racks (the plain catwalk; the
# hydraulic pipe handler is an upgrade, built in handler.py)


def catwalk(r: Rig, lm: Builder, vl: Builder) -> None:
    h = r.floor_half
    g = r.ground
    run = r.ramp_run
    cw_top = g + 1.05
    # V-door ramp (the slide) from the floor edge down to the catwalk.
    z_a, z_b = -h, -h - run
    n = 10
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        ya = -0.05 + (cw_top + 0.05 - -0.05) * t0
        yb = -0.05 + (cw_top + 0.05 - -0.05) * t1
        za = z_a + (z_b - z_a) * t0
        zb = z_a + (z_b - z_a) * t1
        lm.poly([(-0.7, ya, za), (-0.7, yb, zb), (0.7, yb, zb), (0.7, ya, za)], "deck")
    for x in (-0.75, 0.75):
        vl.sweep([(0, -0.15), (0.08, -0.15), (0.08, 0.15), (0, 0.15)], (x, -0.15, z_a), (x, cw_top - 0.1, z_b), "steel")
    vl.handrail([(-0.85, -0.05, z_a - 0.4), (-0.85, cw_top, z_b + 0.4)], "rail", heights=(0.9,))
    vl.handrail([(0.85, -0.05, z_a - 0.4), (0.85, cw_top, z_b + 0.4)], "rail", heights=(0.9,))
    for k in range(3):
        z = z_a - 2.5 - k * 3.0
        y = -0.05 + (cw_top + 0.05) * ((z_a - z) / run)
        vl.ibeam((0, g + 0.1, z), (0, y - 0.25, z), 0.2, 0.2, "steel")
    # The catwalk: a long steel deck at knee height.
    lm.slab(-0.85, 0.85, g, cw_top, -h - run - 13.0, z_b, "steel")
    lm.slab(-0.85, 0.85, cw_top - 0.02, cw_top + 0.01, -h - run - 13.0, z_b, "deck")
    pipe_racks(r, lm, vl, -h - run - 6.5)


def pipe_racks(r: Rig, lm: Builder, vl: Builder, zc: float) -> None:
    """Two racks either side of the catwalk: drill pipe on one, collars and
    casing on the other, on I-beam stands with chocks."""
    g = r.ground
    for sx in (-1, 1):
        for zr in (zc - 4.0, zc, zc + 4.0):
            vl.ibeam((sx * 1.1, g + 0.85, zr), (sx * 5.6, g + 0.85, zr), 0.2, 0.15, "steel")
            for x in (sx * 1.3, sx * 5.4):
                vl.ibeam((x, g + 0.05, zr), (x, g + 0.75, zr), 0.15, 0.15, "steel", up=(1, 0, 0))
            lm.box(0.15, 0.25, 0.25, sx * 5.55, g + 1.05, zr, "orange")
        layers = ((0.0635, 3, 18, "pipe"), (0.105, 1, 9, "collar")) if sx < 0 else ((0.089, 2, 16, "pipe"), (0.0, 0, 0, ""))
        y0 = g + 0.95
        for rr, rows, per, mat in layers:
            if not rows:
                continue
            for row in range(rows):
                for k in range(per - row):
                    x = sx * (1.5 + (k + row * 0.5) * rr * 2.05)
                    yy = y0 + rr + row * rr * 1.75
                    vl.pipe((x, yy, zc - 4.9), (x, yy, zc + 4.9), rr, mat, n=8)
                    vl.pipe((x, yy, zc + 4.3), (x, yy, zc + 4.9), rr * 1.3, "chrome", n=8)
            y0 += rows * rr * 1.75 + rr * 0.6


# ---------------------------------------------------------------------------
# The lease


def pad(r: Rig, lm: Builder, vl: Builder) -> None:
    g = r.ground
    half = r.s["padHalf"]
    n = 12
    s = half * 2 / n
    for i in range(n):
        for j in range(n):
            x = -half + (i + 0.5) * s
            z = -half + (j + 0.5) * s
            lm.box(s, 0.1, s, x, g - 0.05, z, "pad", skip_bottom=True)
    b = half + 1.5
    for (w, d, x, z) in ((b * 2 + 3, 3.0, 0, -b), (b * 2 + 3, 3.0, 0, b), (3.0, b * 2, -b, 0), (3.0, b * 2 - 12, b, -6)):
        lm.box(w, 0.8, d, x, g + 0.25, z, "berm", skip_bottom=True)
    # Lease road out through the gap in the right-hand berm.
    lm.slab(b - 2, b + 40, g - 0.09, g + 0.0, 3.0, 9.0, "pad", skip_bottom=True)


def mats(lm: Builder, x0: float, x1: float, z0: float, z1: float, g: float, along: str = "x") -> None:
    """Timber rig mats (2.4 m wide, 0.2 m thick) laid side by side under a skid; offshore, one steel skid base."""
    if getattr(lm, "afloat", False):
        lm.slab(x0, x1, g, g + 0.2, z0, z1, "steelDark", skip_bottom=True)
        return
    w = 2.4
    if along == "x":
        k = max(1, round((z1 - z0) / w))
        for i in range(k):
            za = z0 + i * (z1 - z0) / k
            lm.slab(x0, x1, g, g + 0.2, za + 0.03, za + (z1 - z0) / k - 0.03, "mats", skip_bottom=True)
    else:
        k = max(1, round((x1 - x0) / w))
        for i in range(k):
            xa = x0 + i * (x1 - x0) / k
            lm.slab(xa + 0.03, xa + (x1 - x0) / k - 0.03, g, g + 0.2, z0, z1, "mats", skip_bottom=True)


def mud_system(r: Rig, lm: Builder, vl: Builder) -> None:
    """Two mud tanks west of the rig with the shaker, degasser and mud-gas
    separator on top, and two triplex pumps beyond them."""
    g = r.ground + 0.2  # on mats
    mats(lm, -15.4, -8.6, -9.0, 9.0, r.ground, along="z")
    for k, (z0, z1) in enumerate(((0.5, 8.5), (-8.0, 0.0))):
        x0, x1 = -14.8, -9.2
        top = g + 2.5
        lm.slab(x0, x1, g, top, z0, z1, "tank")
        # Stiffener ribs down the sides.
        for z in [z0 + 0.6 + i * 1.2 for i in range(int((z1 - z0) / 1.2))]:
            vl.tube((x1 + 0.04, g + 0.1, z), (x1 + 0.04, top - 0.05, z), 0.08, "tank")
            vl.tube((x0 - 0.04, g + 0.1, z), (x0 - 0.04, top - 0.05, z), 0.08, "tank")
        lm.slab(x0 - 0.3, x1 + 0.3, top, top + 0.05, z0, z1, "grating")
        vl.handrail([(x1 + 0.28, top + 0.05, z0), (x1 + 0.28, top + 0.05, z1)], "rail")
        vl.handrail([(x0 - 0.28, top + 0.05, z0), (x0 - 0.28, top + 0.05, z1)], "rail")
        # Agitator motors standing on the deck.
        for z in (z0 + 2.0, (z0 + z1) / 2, z1 - 2.0):
            lm.cylinder(0.25, 0.5, -12.0, top + 0.3, z, "blue")
            lm.box(0.45, 0.35, 0.45, -12.0, top + 0.72, z, "blue")
        # Hoppers and a ladder.
        vl.ladder(x1 + 0.6, r.ground, top, z1 - 0.7, -math.pi / 2, "rail", cage=False)
        if k == 0:
            # Shale shaker at the flowline end, its screens tilted.
            lm.box(1.8, 1.0, 2.4, -10.6, top + 0.55, 7.0, "blue")
            lm.poly([(-11.4, top + 1.3, 6.0), (-9.8, top + 1.3, 6.0), (-9.8, top + 1.05, 8.1), (-11.4, top + 1.05, 8.1)], "grating")
            lm.cylinder(0.2, 0.5, -10.6, top + 1.3, 5.7, "steelDark", axis="x")
            # Desander and desilter cones on a manifold.
            for i in range(4):
                lm.cylinder(0.16, 0.9, -13.8 + i * 0.4, top + 0.9, 3.0, "steel", r2=0.05)
            vl.pipe((-14.0, top + 1.35, 3.0), (-12.4, top + 1.35, 3.0), 0.08, "steel")
            # Mud-gas separator: a tall vessel with its vent going up.
            lm.vessel(0.45, 3.6, -8.5, g + 2.0, 8.0, "whitePlain")
            vl.pipe((-8.5, g + 3.8, 8.0), (-8.5, g + 11.5, 8.0), 0.08, "steel")
            vl.tube((-8.5, g + 6.0, 8.0), (-9.2, top + 0.2, 7.6), 0.05, "steel")
            if r.afloat:
                continue  # its flare line runs out along the burner boom (afloat.py)
            # The flare line from the separator out to the flare stack.
            vl.path([(-8.5, g + 0.6, 8.4), (-6.0, r.ground + 0.25, 11.0), (14.0, r.ground + 0.25, 11.0), (20.0, r.ground + 0.25, -30.0), (r.s["flare"][0], r.ground + 0.25, r.s["flare"][1])], 0.09, "steel")
    # Mud pumps: triplexes on skids (two, or three on the bigger rigs), their
    # pulsation dampeners on top.
    pump_z = (2.0, -4.5, -11.0)[: r.mud_pumps]
    mats(lm, -24.0, -17.0, min(pump_z) - 3.5, max(pump_z) + 4.0, r.ground, along="z")
    for z in pump_z:
        lm.slab(-23.6, -17.4, g, g + 0.3, z - 2.0, z + 2.0, "steelDark")
        lm.slab(-21.6, -18.4, g + 0.3, g + 1.9, z - 1.3, z + 1.3, "red")  # power end
        lm.slab(-23.2, -21.6, g + 0.3, g + 1.3, z - 1.0, z + 1.0, "steelDark")  # fluid end
        for i in range(3):
            vl.pipe((-22.8, g + 0.8, z - 0.6 + i * 0.6), (-21.6, g + 0.8, z - 0.6 + i * 0.6), 0.12, "chrome")
        lm.sphere(0.42, -22.4, g + 1.75, z, "red", n=16)
        lm.cylinder(0.55, 1.6, -19.0, g + 2.6, z, "blue", axis="z")  # AC motor
        lm.box(0.8, 0.5, 0.6, -19.0, g + 3.55, z, "blue")
        vl.path([(-22.4, g + 2.1, z), (-22.4, g + 2.4, z), (-16.0, g + 2.4, z), (-16.0, g + 0.3, z), (-6.0, r.ground + 0.3, -1.6)], 0.07, "steel")
        vl.path([(-23.2, g + 0.5, z), (-24.2, g + 0.5, z), (-24.2, g + 0.5, z - 3.0), (-14.8, g + 0.5, -3.0)], 0.12, "steel")
    # The discharge line climbs the substructure to the standpipe manifold.
    vl.path([(-6.0, r.ground + 0.3, -1.6), (r.floor_half + 0.4, r.ground + 0.3, 3.2), (r.floor_half + 0.4, -0.2, 3.2), (r.corner(1, 0)[0] + 0.28, 0.4, r.corner(1, 0)[2])], 0.07, "steel")


def power(r: Rig, lm: Builder, vl: Builder) -> None:
    """Gen sets, the VFD house, the fuel tank, the boiler house and the water tank."""
    G = r.ground
    g = G + 0.2
    gen_x = (-22.5, -17.0, -28.0, -33.5)[: r.gen_sets]
    mats(lm, min(gen_x) - 2.8, -6.0, -24.0, -15.0, G, along="x")
    for i, x in enumerate(gen_x):
        x0, x1 = x - 2.4, x + 2.4
        lm.slab(x0, x1, g, g + 3.0, -22.5, -17.0, "white")
        lm.slab(x0 - 0.05, x1 + 0.05, g + 3.0, g + 3.15, -22.6, -16.9, "whitePlain")
        # Radiator end: a dark grille.
        lm.slab(x0 + 0.3, x1 - 0.3, g + 0.3, g + 2.7, -16.98, -16.92, "steelDark")
        for k in range(12):
            vl.tube((x0 + 0.5 + k * 0.33, g + 0.3, -16.9), (x0 + 0.5 + k * 0.33, g + 2.7, -16.9), 0.03, "steel")
        # Exhaust stacks with rain caps.
        for sx in (-0.8, 0.8):
            vl.pipe((x + sx, g + 3.1, -21.0), (x + sx, g + 5.2, -21.0), 0.16, "steelDark")
            vl.pipe((x + sx, g + 5.2, -21.0), (x + sx - 0.3, g + 5.4, -21.0), 0.16, "steelDark")
        # Door and steps.
        lm.slab(x1 + 0.01, x1 + 0.05, g, g + 2.1, -20.8, -19.9, "whitePlain")
        lm.box(0.9, 0.2, 0.9, x1 + 0.5, g + 0.4, -20.35, "grating")
    # VFD house (rig power controls), blue.
    lm.slab(-12.0, -6.5, g, g + 3.0, -23.0, -18.0, "blue")
    lm.slab(-12.05, -6.45, g + 3.0, g + 3.1, -23.05, -17.95, "whitePlain")
    for x in (-11.2, -9.5, -7.8):
        lm.box(0.9, 0.8, 0.9, x, g + 3.5, -20.5, "whitePlain")  # air conditioners
    # Cable trays from the VFD house to the rig and the pumps.
    vl.path([(-7.0, g + 2.4, -18.0), (-7.0, g + 2.4, -8.5), (-r.floor_half, -1.5, -4.0)], 0.12, "steelDark")
    # Fuel tank on skids.
    mats(lm, 6.0, 15.0, -24.0, -17.0, G, along="x")
    lm.vessel(1.3, 7.5, 10.5, g + 1.6, -20.5, "whitePlain", axis="x", n=24)
    for x in (8.2, 12.8):
        lm.slab(x - 0.3, x + 0.3, g, g + 0.6, -21.6, -19.4, "steelDark")
    # Boiler house with its stack (winter rigs keep the lines warm).
    mats(lm, 16.0, 22.0, -14.0, -6.0, G, along="x")
    lm.slab(16.5, 21.5, g, g + 3.0, -13.5, -6.5, "white")
    lm.slab(16.45, 21.55, g + 3.0, g + 3.15, -13.55, -6.45, "whitePlain")
    vl.pipe((20.0, g + 3.1, -8.0), (20.0, g + 9.0, -8.0), 0.25, "steelDark")
    vl.path([(16.5, g + 2.2, -10.0), (r.floor_half + 0.3, g + 2.2, -6.0), (r.floor_half + 0.3, -1.0, -3.0)], 0.05, "steel")
    # Water tank: a vertical tank by the boiler.
    lm.vessel(1.4, 4.5, 24.0, g + 2.3, -10.0, "tank", n=24)
    vl.ladder(24.0, g, g + 4.5, -8.55, math.pi, "rail", cage=True)


def lease_kit(r: Rig, lm: Builder, vl: Builder) -> None:
    """The accumulator, choke manifold, shacks, light towers, windsocks, flare
    stack and power line: the things that make it a working lease."""
    G = r.ground
    g = G + 0.2
    # Accumulator (BOP closing unit): a red skid with rows of nitrogen bottles.
    mats(lm, 7.5, 11.5, -6.0, -1.0, G, along="z")
    lm.slab(8.0, 11.0, g, g + 0.25, -5.5, -1.5, "steelDark")
    lm.slab(8.2, 9.4, g + 0.25, g + 1.6, -5.2, -1.8, "red")  # pumps and controls
    for row in range(2):
        for k in range(7):
            lm.cylinder(0.12, 1.5, 9.9 + row * 0.32, g + 1.0, -5.1 + k * 0.48, "red", n=10)
    vl.handrail([(8.0, g + 0.25, -5.5), (11.0, g + 0.25, -5.5)], "rail", heights=(1.0,))
    # Choke manifold: a frame of valves with hand wheels, and the panel.
    mats(lm, 5.5, 9.5, 1.0, 4.0, G, along="z")
    lm.slab(5.8, 9.2, g, g + 0.2, 1.4, 3.6, "steelDark")
    vl.pipe((6.0, g + 0.9, 2.2), (9.0, g + 0.9, 2.2), 0.06, "steel")
    vl.pipe((6.0, g + 0.9, 3.0), (9.0, g + 0.9, 3.0), 0.06, "steel")
    for x in (6.4, 7.5, 8.6):
        vl.pipe((x, g + 0.2, 2.2), (x, g + 0.9, 2.2), 0.06, "steel")
        vl.valve(x, g + 0.9, 2.2, "x", 0.2, "steel", "red")
        vl.valve(x, g + 0.9, 3.0, "x", 0.2, "steel", "red")
    lm.box(0.8, 1.4, 0.4, 9.0, g + 0.9, 1.6, "orange")
    # Shacks: the toolpush's office, the crew change house, the parts house.
    for (x, z, w, d, mat) in ((17.0, 8.0, 3.4, 11.0, "white"), (17.0, 22.0, 3.4, 11.0, "white"), (-20.0, 14.0, 3.2, 9.0, "white")):
        mats(lm, x - w / 2 - 0.4, x + w / 2 + 0.4, z - d / 2 - 0.4, z + d / 2 + 0.4, G, along="x")
        shack(lm, vl, x, g, z, w, d, 3.0, facing=-1 if x > 0 else 1)
    # Light towers: a diesel trailer with a mast and four lamps.
    for (x, z) in ((-14.0, 14.5), (14.0, -14.5)):
        lm.slab(x - 1.0, x + 1.0, G, G + 1.3, z - 1.4, z + 1.4, "orange")
        vl.tube((x, G + 1.3, z), (x, G + 9.0, z), 0.16, "steel")
        lm.slab(x - 1.0, x + 1.0, G + 8.9, G + 9.0, z - 0.2, z + 0.2, "steelDark")
        for sx in (-0.7, -0.25, 0.25, 0.7):
            lm.box(0.4, 0.35, 0.2, x + sx, G + 9.25, z, "steelDark")
    # Windsocks on poles (an H2S habit: everyone knows which way the gas goes).
    for (x, z) in ((-27.0, 27.0), (27.0, -27.0), (4.0, 14.0)):
        vl.pipe((x, G, z), (x, G + 7.5, z), 0.05, "steel")
        lm.cylinder(0.32, 1.6, x + 0.8, G + 7.3, z, "orange", axis="x", n=12, r2=0.16)
    if r.afloat:
        return
    # Flare stack out past the lease, its pilot on top.
    fx, fz = r.s["flare"]
    mats(lm, fx - 1.8, fx + 1.8, fz - 1.8, fz + 1.8, G, along="x")
    vl.pipe((fx, G + 0.2, fz), (fx, G + 10.0, fz), 0.2, "steelDark")
    lm.cylinder(0.32, 0.6, fx, G + 10.3, fz, "steelDark")
    vl.pipe((fx + 0.3, G + 0.3, fz), (fx + 0.3, G + 10.3, fz), 0.02, "steel")
    for a in (0, 2.1, 4.2):
        vl.hose((fx, G + 9.0, fz), (fx + 7 * math.cos(a), G + 0.3, fz + 7 * math.sin(a)), 0.1, 0.01, "dark", steps=4)
    # Power poles along the lease road, just outside the berm (d: how much
    # bigger this rig's pad is than the single's).
    d = r.s["padHalf"] - 30.0
    for k in range(6):
        z = 34.0 - k * 22.0
        vl.pipe((36.0 + d, G, z), (36.0 + d, G + 9.5, z), 0.13, "dark")
        vl.tube((34.8 + d, G + 8.9, z), (37.2 + d, G + 8.9, z), 0.12, "dark")
    for k in range(5):
        z0, z1 = 34.0 - k * 22.0, 34.0 - (k + 1) * 22.0
        for x in (35.0 + d, 37.0 + d):
            vl.hose((x, G + 9.0, z0), (x, G + 9.0, z1), 0.6, 0.01, "dark", steps=6)
    # Lease sign at the entrance (blank board; the name is the game's to paint).
    vl.pipe((32.0 + d, G, 10.5), (32.0 + d, G + 2.2, 10.5), 0.04, "steel")
    vl.pipe((32.0 + d, G, 12.5), (32.0 + d, G + 2.2, 12.5), 0.04, "steel")
    lm.slab(31.95 + d, 32.05 + d, G + 1.2, G + 2.2, 10.3, 12.7, "whitePlain")


def shack(lm: Builder, vl: Builder, x: float, g: float, z: float, w: float, d: float, h: float, facing: int) -> None:
    """A skid shack: ribbed walls, a roof, a door with steps and a landing,
    windows that glow at night (the windows are lamps, in build.py)."""
    lm.slab(x - w / 2, x + w / 2, g + 0.3, g + h, z - d / 2, z + d / 2, "white")
    lm.slab(x - w / 2 - 0.1, x + w / 2 + 0.1, g + h, g + h + 0.15, z - d / 2 - 0.1, z + d / 2 + 0.1, "whitePlain")
    lm.slab(x - w / 2, x + w / 2, g, g + 0.3, z - d / 2, z + d / 2, "steelDark")
    fx = x + facing * w / 2
    lm.slab(fx - 0.03, fx + 0.03, g + 0.3, g + 2.4, z - 0.45, z + 0.45, "whitePlain")
    lm.box(1.2, 0.08, 1.4, fx + facing * 0.65, g + 0.3, z, "grating")
    vl.handrail([(fx + facing * 1.25, g + 0.3, z - 0.7), (fx + facing * 1.25, g + 0.3, z + 0.7)], "rail", heights=(1.0,))
    lm.box(0.9, 0.9, 0.7, x, g + h + 0.6, z + d / 2 - 1.5, "whitePlain")  # air conditioner
    vl.pipe((x - w / 2 + 0.3, g + h, z - d / 2 + 0.6), (x - w / 2 + 0.3, g + h + 0.8, z - d / 2 + 0.6), 0.05, "steelDark")


def shack_windows(x: float, g: float, z: float, w: float, d: float, facing: int) -> list[tuple]:
    fx = x + facing * (w / 2 + 0.01)
    return [(fx, g + 1.7, z + dz) for dz in (-d / 2 + 1.2, -2.0, 2.0, d / 2 - 1.2)]
