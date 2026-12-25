"""
The deck of the drillship, for the rig kit (build.py): what stands round the
floor and mast on a ship's deck, in place of the lease. The hull under it, the
wake and the sea are the game's (src/render/site.ts).

          -z  the bow: helideck, bridge and accommodation
              riser joints, pipe deck, catwalk; burner boom out to port
              crane            rig and moonpool        crane
              riser joints, crane
          +z  the engine casing and its funnels, the stern

The deck's outline is render.json's site.ship.deck, the one the game's hull is
built to. Metres in the game's frame, as in land.py.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import afloat
from geo import Builder, prof_square
from land import Rig

ROOT = Path(__file__).resolve().parent.parent.parent.parent
SHIP = json.loads((ROOT / "src/data/tuning/render.json").read_text())["site"]["ship"]
#: The starboard half of the deck's edge, (x, z) from the stern to the bow.
EDGE = [tuple(p) for p in SHIP["deck"]]
HALF = max(x for x, _ in EDGE)
STERN, BOW = EDGE[0][1], EDGE[-1][1]

# The accommodation across the ship, its storeys, the bridge on top with its
# wings out over the sides, and the helideck in front of it, over the bow.
HOUSE = (-20.0, 20.0, -96.0, -82.0)
STOREYS, STOREY_M = 5, 2.9
BRIDGE = (-25.0, 25.0, -95.0, -86.0)
BRIDGE_M = 3.4
HELI = (float(SHIP["heli"]["x"]), float(SHIP["heli"]["z"]), 11.5)
CRANES = ((-23.0, -27.0, (0.35, 0.62, -0.6)), (23.5, -46.0, (-0.25, 0.72, 0.62)), (23.5, 32.0, (-0.5, 0.5, 0.55)))
CASING = (-8.0, 8.0, 60.0, 76.0)
CASING_M = 11.0


def heli_y(r: Rig) -> float:
    """The helideck's top. render.json's site.ship.heli.upM is this, over the deck."""
    return r.ground + STOREYS * STOREY_M + BRIDGE_M + 1.2


def half_at(z: float) -> float:
    """Half the deck's width at z."""
    for (xa, za), (xb, zb) in zip(EDGE[:-1], EDGE[1:]):
        if zb <= z <= za:
            return xa if za == zb else xa + (xb - xa) * (za - z) / (za - zb)
    return 0.0


def deck(r: Rig, lm: Builder, vl: Builder) -> None:
    g = r.ground
    # Plates across the ship, cut where the edge turns.
    zs = sorted({z for _, z in EDGE} | {STERN - k * (STERN - BOW) / 24 for k in range(25)}, reverse=True)
    for za, zb in zip(zs[:-1], zs[1:]):
        ha, hb = half_at(za), half_at(zb)
        n = 7
        for i in range(n):
            u0, u1 = i / n * 2 - 1, (i + 1) / n * 2 - 1
            pts = [(u0 * ha, g, za), (u1 * ha, g, za), (u1 * hb, g, zb), (u0 * hb, g, zb)]
            if hb < 0.01:
                pts = pts[:3]
            lm.poly(pts, "hullDeck")
    ring = [(x, z) for x, z in EDGE] + [(-x, z) for x, z in reversed(EDGE[:-1])]
    ring.append(ring[0])
    for (xa, za), (xb, zb) in zip(ring[:-1], ring[1:]):
        vl.sweep(prof_square(0.3), (xa, g + 0.12, za), (xb, g + 0.12, zb), "steelDark", segments=max(1, round(math.dist((xa, za), (xb, zb)) / 14)), caps=False)
    afloat.deck_rail(vl, g, [(x * 0.985, z) for x, z in ring])
    # The walkways down each side, from the accommodation to the stern.
    for s in (-1, 1):
        for x in (HALF - 1.0, HALF - 2.6):
            lm.slab(s * x - 0.08, s * x + 0.08, g, g + 0.012, HOUSE[3], STERN - 4, "rail", skip_bottom=True)
    # Anchor windlasses and bitts on the bow and the stern.
    for s in (-1, 1):
        lm.cylinder(0.9, 2.2, s * 5.0, g + 1.1, BOW + 15.0, "steelDark", axis="x", n=14)
        lm.box(1.2, 1.6, 2.4, s * 7.2, g + 0.8, BOW + 15.0, "blue")
        for z in (BOW + 24.0, STERN - 3.0):
            for d in (-0.7, 0.7):
                lm.cylinder(0.3, 1.1, s * min(14.0, half_at(z) - 3.0) + d, g + 0.55, z, "steelDark", n=10)


def accommodation(r: Rig, lm: Builder, vl: Builder) -> None:
    """Five storeys across the ship with a walkway along each on the rig's side, and the bridge over them."""
    g = r.ground
    x0, x1, z0, z1 = HOUSE
    top = g + STOREYS * STOREY_M
    lm.slab(x0, x1, g, top, z0, z1, "white")
    # A blue band round the foot, the orange doors, and the firewall toward the rig.
    lm.slab(x0 - 0.02, x1 + 0.02, g + 0.4, g + 1.2, z1, z1 + 0.03, "blue")
    for k in range(1, STOREYS):
        y = g + k * STOREY_M
        lm.slab(x0 - 1.1, x1 + 1.1, y - 0.1, y, z1, z1 + 1.2, "steel")
        for h in (0.55, 1.1):
            vl.sweep(prof_square(0.05), (x0 - 1.05, y + h, z1 + 1.15), (x1 + 1.05, y + h, z1 + 1.15), "rail", segments=8, caps=False)
        for i in range(12):
            x = x0 - 1.05 + i * (x1 - x0 + 2.1) / 11
            vl.sweep(prof_square(0.06), (x, y, z1 + 1.15), (x, y + 1.1, z1 + 1.15), "rail", segments=1, caps=False)
    for i in range(7):
        x = x0 - 1.0 + i * (x1 - x0 + 2.0) / 6
        vl.sweep(prof_square(0.14), (x, g, z1 + 1.1), (x, top, z1 + 1.1), "steel", segments=5)
    for k in range(STOREYS):
        for s in (-1, 1):
            lm.box(0.95, 2.0, 0.06, s * 15.6, g + k * STOREY_M + 1.05, z1 + 0.02, "orange" if k == 0 else "steelDark")

    # The bridge: wider than the house, windows all round under a deep eave.
    bx0, bx1, bz0, bz1 = BRIDGE
    lm.slab(bx0, bx1, top, top + 0.3, bz0, bz1, "steel")
    lm.slab(bx0 + 0.2, bx1 - 0.2, top + 0.3, top + BRIDGE_M, bz0 + 0.2, bz1 - 0.2, "whitePlain")
    lm.slab(bx0 + 0.12, bx1 - 0.12, top + 1.3, top + 2.5, bz0 + 0.12, bz1 - 0.12, "glass")
    lm.slab(bx0 - 0.4, bx1 + 0.4, top + BRIDGE_M, top + BRIDGE_M + 0.25, bz0 - 0.4, bz1 + 0.4, "whitePlain")
    lm.slab(bx0 - 0.42, bx1 + 0.42, top + BRIDGE_M + 0.02, top + BRIDGE_M + 0.2, bz1 + 0.38, bz1 + 0.44, "orange")
    for s in (-1, 1):
        # The wings stand out over the house's ends, on a brace each.
        vl.sweep(prof_square(0.25), (s * 24.0, top, -90.0), (s * 20.0, top - 4.0, -90.0), "steel", segments=2)
    # The mast on its roof, with the radars and the satellite domes that hold the ship's position.
    roof = top + BRIDGE_M + 0.25
    for sx in (-0.9, 0.9):
        vl.sweep(prof_square(0.22), (sx, roof, -88.0), (sx * 0.4, roof + 11.0, -88.0), "whitePlain", segments=5)
    for y, w in ((4.0, 3.4), (6.5, 2.6), (9.0, 4.4)):
        lm.box(w, 0.22, 0.5, 0.0, roof + y, -87.6, "whitePlain")
    vl.pipe((0.0, roof + 10.8, -88.0), (0.0, roof + 14.5, -88.0), 0.05, "steel")
    for x, rad in ((-9.0, 1.5), (9.0, 1.5), (-14.0, 0.9), (14.0, 0.9)):
        lm.cylinder(rad * 0.5, 1.0, x, roof + 0.5, -89.0, "whitePlain", n=12)
        lm.sphere(rad, x, roof + 0.9 + rad * 0.8, -89.0, "whitePlain", n=14)

    def foot(x: float, z: float) -> tuple[float, float, float]:
        # Its after struts stand on the house's face, the fore ones on the foredeck.
        return (x, top - 1.0, z0) if z > HELI[1] + 2 else (x * 0.8, g, max(z, BOW + 7))

    afloat.helideck(lm, vl, HELI, heli_y(r), foot)


def pipe_deck(r: Rig, lm: Builder, vl: Builder) -> None:
    """Casing left of the catwalk, riser joints in their buoyancy fore and aft, and the supply boat's boxes."""
    g = r.ground
    # Bays: middle x, pipe radius, how many wide and high, paint, and from z to z.
    bays = (
        (-9.4, 0.17, 9, 3, "pipe", -45.0, -29.0),
        (-15.0, 0.25, 7, 3, "collar", -45.0, -31.0),
        (12.0, 0.62, 8, 2, "orange", -76.0, -54.0),
        (-10.5, 0.62, 9, 2, "whitePlain", -76.0, -54.0),
        (2.0, 0.62, 9, 3, "orange", 30.0, 52.0),
    )
    for x, size, wide, high, mat, z0, z1 in bays:
        for z in (z0 + 1.5, (z0 + z1) / 2, z1 - 1.5):
            lm.box(wide * size * 2 + 0.9, 0.35, 0.35, x, g + 0.18, z, "steel")
            for s in (-1, 1):
                lm.box(0.2, 0.6 + size * 2 * high, 0.25, x + s * (wide * size + 0.35), g + 0.3 + size * high, z, "steelDark")
        for row in range(high):
            for k in range(wide - row):
                px = x + (k - (wide - row - 1) / 2) * size * 2.03
                py = g + 0.36 + size * (1 + row * 1.76)
                vl.pipe((px, py, z0), (px, py, z1), size, mat, n=8 if size > 0.4 else 7, segments=2)
                if size > 0.4:
                    # The joint's steel ends stick out of its floats.
                    vl.pipe((px, py, z0 - 0.9), (px, py, z0), 0.27, "steelDark", n=6, segments=1)
                    vl.pipe((px, py, z1), (px, py, z1 + 0.9), 0.27, "steelDark", n=6, segments=1)
    afloat.containers(lm, g, ((12.0, -31.0, 0, "blue"), (12.0, -37.6, 0, "orange"), (12.0, -31.0, 1, "whitePlain"), (15.2, -31.0, 0, "red"), (15.2, -37.6, 0, "tank"), (-20.0, 34.0, 0, "blue"), (-20.0, 41.0, 0, "red")))


def engine_casing(r: Rig, lm: Builder, vl: Builder) -> None:
    """The casing over the engine rooms, right aft: louvres, and a funnel for each pair of engines."""
    g = r.ground
    x0, x1, z0, z1 = CASING
    lm.slab(x0, x1, g, g + CASING_M, z0, z1, "white")
    lm.slab(x0 - 0.2, x1 + 0.2, g + CASING_M, g + CASING_M + 0.25, z0 - 0.2, z1 + 0.2, "whitePlain")
    lm.slab(x0 - 0.02, x1 + 0.02, g + 0.4, g + 1.2, z0 - 0.03, z0, "blue")
    for k in range(3):
        lm.slab(x0 + 1.5 + k * 4.6, x0 + 4.8 + k * 4.6, g + 4.5, g + 8.5, z0 - 0.06, z0, "steelDark")
    for s in (-1, 1):
        lm.slab(s * 5.0 - 2.0, s * 5.0 + 2.0, g + CASING_M, g + CASING_M + 6.0, 65.0, 72.0, "blue")
        lm.slab(s * 5.0 - 2.05, s * 5.0 + 2.05, g + CASING_M + 3.6, g + CASING_M + 4.7, 64.95, 72.05, "orange")
        for z in (66.5, 68.5, 70.5):
            vl.pipe((s * 5.0, g + CASING_M + 6.0, z), (s * 5.0, g + CASING_M + 8.2, z + 0.4), 0.45, "steelDark", n=8, segments=1)


def burner_boom(r: Rig, lm: Builder, vl: Builder) -> None:
    """The flare boom out over the port side, its line inside it and the burner at the end."""
    g = r.ground
    fx, fz = r.s["flare"]
    line = [(-8.5, g + 0.8, 8.4), (-8.0, g + 0.3, 11.0), (-HALF + 3.2, g + 0.3, 11.0), (-HALF + 3.2, g + 0.3, fz)]
    afloat.boom(lm, vl, g, (-HALF + 0.4, g + 1.2, fz), (fx + 0.6, g + 9.6, fz), (fx, fz), (-HALF + 1.4, fz), 10, line)


def build(r: Rig, lm: Builder, vl: Builder) -> None:
    deck(r, lm, vl)
    accommodation(r, lm, vl)
    engine_casing(r, lm, vl)
    for x, z, aim in CRANES:
        afloat.crane(r, lm, vl, x, z, aim)
    for side in (-1, 1):
        for z in (-74.0, -63.0, 56.0):
            afloat.lifeboat(r, lm, vl, side, z, HALF)
    pipe_deck(r, lm, vl)
    burner_boom(r, lm, vl)


def lamps(r: Rig, b: Builder) -> None:
    """The cabins' windows, the bridge's instruments, the lights on the helideck, the cranes and the casing."""
    g = r.ground
    x0, x1, z0, z1 = HOUSE
    for k in range(STOREYS):
        y = g + k * STOREY_M + 1.65
        for i in range(14):
            # Some of the night shift's cabins are dark.
            x = x0 + 2.6 + i * 2.65
            if (i * 5 + k * 3) % 7 not in (0, 3) and abs(abs(x) - 15.6) > 1.1:
                b.box(1.0, 0.8, 0.03, x, y, z1 + 0.03, "window")
            if (i * 3 + k * 5) % 8 > 2:
                b.box(1.0, 0.8, 0.03, x, y, z0 - 0.02, "window")
        for i in range(5):
            for s, x in ((2, x0 - 0.02), (3, x1 + 0.02)):
                if (i * s + k * 2) % 5 != 0:
                    b.box(0.03, 0.8, 1.0, x, y, z0 + 2.0 + i * 2.5, "window")
    afloat.heli_lamps(b, HELI, heli_y(r))
    afloat.crane_lamps(b, g, CRANES)
    for x in (-6.0, 0.0, 6.0):
        b.box(0.5, 0.3, 0.2, x, g + CASING_M - 0.8, CASING[2] - 0.12, "lamp")
    b.box(0.35, 0.35, 0.35, 0.0, g + STOREYS * STOREY_M + BRIDGE_M + 14.9, -88.0, "lamp")


def night_lights(r: Rig, light, P) -> list:
    """Floods for the night bake: down the crane columns, along the accommodation, over the helideck and the after deck."""
    g = r.ground
    out = []
    for i, (x, z, _aim) in enumerate(CRANES):
        ahead = -1 if z > 0 else 1
        out.append(light(f"crane{i}", "SPOT", 14000, 2600, P(x, g + afloat.PEDESTAL_M - 1.0, z + 1.6 * ahead), P(x * 0.4, g, z + 11.0 * ahead), spot_deg=115))
    for k in range(STOREYS):
        for x in (-14.0, 0.0, 14.0):
            out.append(light(f"walk{k}{x}", "POINT", 45, 3000, P(x, g + (k + 1) * STOREY_M - 0.4, HOUSE[3] + 0.9), None))
    for s in (-1, 1):
        out.append(light(f"house{s}", "SPOT", 12000, 2600, P(s * 16.0, g + STOREYS * STOREY_M - 0.5, HOUSE[3] + 1.6), P(s * 10.0, g, -62.0), spot_deg=115))
    out.append(light("heli", "POINT", 700, 3600, P(HELI[0], heli_y(r) + 3.0, HELI[1]), None))
    out.append(light("aft", "SPOT", 12000, 2600, P(0.0, g + CASING_M - 0.5, CASING[2] - 1.0), P(0.0, g, 40.0), spot_deg=115))
    return out
