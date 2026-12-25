"""
The deck of an offshore rig, for the rig kit (build.py): what stands round the
heavy rig's floor and mast on the jackup and the semi, in place of the lease.
The hull, the legs and the sea are the game's (src/render/site.ts), since the
two rigs differ there and share this deck.

          -z  burner boom, pipe deck, catwalk    accommodation, helideck
              crane                               crane
              gen sets, pumps      rig            boiler, tanks
          +z  lifeboats, cabins, doghouse         cabins, stores

Metres in the game's frame, as in land.py.
"""

from __future__ import annotations

import math

from geo import Builder, prof_square
from land import Rig

# The deck's plan: the same as render.json's site.hull.
X0, X1, Z0, Z1 = -38.0, 38.0, -56.0, 38.0
# The accommodation block, its storeys, and the helideck on its roof.
HOUSE = (15.0, 36.0, -54.0, -40.0)
STOREYS, STOREY_M = 5, 2.9
HELI = (27.0, -49.0, 11.0)
CRANES = ((-31.0, -30.0, (0.62, 0.42, -0.66)), (31.5, -30.0, (-0.42, 0.86, -0.2)))
PEDESTAL_M, BOOM_M = 13.0, 36.0


def heli_y(r: Rig) -> float:
    """The helideck's top. render.json's site.heli.upM is this, over the deck."""
    return r.ground + STOREYS * STOREY_M + 2.2


def deck(r: Rig, lm: Builder, vl: Builder) -> None:
    g = r.ground
    nx, nz = 10, 12
    w, d = (X1 - X0) / nx, (Z1 - Z0) / nz
    for i in range(nx):
        for j in range(nz):
            lm.box(w, 0.1, d, X0 + (i + 0.5) * w, g - 0.05, Z0 + (j + 0.5) * d, "hullDeck", skip_bottom=True)
    # A kerb round the edge, and the handrail on it. The rail's own sweeps:
    # geo.py's handrail would cut 340 m of it into far more triangles than it needs.
    ring = [(X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1), (X0, Z0)]
    for (xa, za), (xb, zb) in zip(ring[:-1], ring[1:]):
        lm.slab(min(xa, xb) - 0.15, max(xa, xb) + 0.15, g, g + 0.25, min(za, zb) - 0.15, max(za, zb) + 0.15, "steelDark")
    deck_rail(vl, g, ring)
    # Walkways painted on the deck, from the cabins forward to the accommodation.
    for x0, x1, z0, z1 in ((25.0, 25.15, -38.0, 21.0), (26.8, 26.95, -38.0, 21.0), (-26.95, -26.8, -14.0, 21.0), (-25.15, -25.0, -14.0, 21.0)):
        lm.slab(x0, x1, g, g + 0.012, z0, z1, "rail", skip_bottom=True)


def deck_rail(vl: Builder, g: float, ring: list[tuple[float, float]]) -> None:
    """The handrail along a deck's edge: two rails and a post every 4 m."""
    for (xa, za), (xb, zb) in zip(ring[:-1], ring[1:]):
        long = math.dist((xa, za), (xb, zb))
        for h in (0.6, 1.15):
            vl.sweep(prof_square(0.05), (xa, g + h, za), (xb, g + h, zb), "rail", segments=max(1, round(long / 12)), caps=False)
        for k in range(round(long / 4)):
            t = k * 4 / long
            x, z = xa + (xb - xa) * t, za + (zb - za) * t
            vl.sweep(prof_square(0.06), (x, g + 0.2, z), (x, g + 1.15, z), "rail", segments=1, caps=False)


def accommodation(r: Rig, lm: Builder, vl: Builder) -> None:
    """Five storeys of cabins with walkways outside them, stairs up the side, and the helideck over the top."""
    g = r.ground
    x0, x1, z0, z1 = HOUSE
    top = g + STOREYS * STOREY_M
    lm.slab(x0, x1, g, top, z0, z1, "white")
    lm.slab(x0 - 0.2, x1 + 0.2, top, top + 0.2, z0 - 0.2, z1 + 0.2, "whitePlain")
    for k in range(1, STOREYS):
        y = g + k * STOREY_M
        # The walkway along the face toward the rig, and round its end.
        lm.slab(x0 - 1.2, x1, y - 0.1, y, z1, z1 + 1.2, "steel")
        lm.slab(x0 - 1.2, x0, y - 0.1, y, z0, z1, "steel")
        for h in (0.55, 1.1):
            vl.sweep(prof_square(0.05), (x0 - 1.15, y + h, z1 + 1.15), (x1, y + h, z1 + 1.15), "rail", segments=5, caps=False)
            vl.sweep(prof_square(0.05), (x0 - 1.15, y + h, z0), (x0 - 1.15, y + h, z1 + 1.15), "rail", segments=4, caps=False)
        for i in range(8):
            x = x0 - 1.15 + i * (x1 - x0 + 1.15) / 7
            vl.sweep(prof_square(0.06), (x, y, z1 + 1.15), (x, y + 1.1, z1 + 1.15), "rail", segments=1, caps=False)
    for i in range(5):
        x = x0 - 1.1 + i * (x1 - x0 + 1.0) / 4
        vl.sweep(prof_square(0.14), (x, g, z1 + 1.1), (x, top, z1 + 1.1), "steel", segments=5)
    # A stripe, doors, and the plant on the roof.
    lm.slab(x0 - 0.02, x1, g + 0.4, g + 1.1, z1, z1 + 0.03, "blue")
    for k in range(STOREYS):
        lm.box(0.95, 2.0, 0.06, x0 + 3.2, g + k * STOREY_M + 1.05, z1 + 0.02, "orange" if k == 0 else "steelDark")
    for x in (x0 + 2.0, x0 + 4.6):
        lm.box(1.8, 1.5, 1.8, x, top + 0.95, z1 - 1.6, "whitePlain")
    # The radio mast and its dome.
    vl.path([(x0 + 1.2, top, z0 + 1.6), (x0 + 1.2, top + 11.0, z0 + 1.6)], 0.09, "steel")
    lm.sphere(1.0, x0 + 3.6, top + 1.4, z0 + 2.4, "whitePlain", n=14)

    helideck(lm, vl, HELI, heli_y(r), lambda x, z: (min(x1, max(x0, x)), top + 0.1, min(z1, max(z0, z))))


def helideck(lm: Builder, vl: Builder, at: tuple[float, float, float], y: float, foot) -> None:
    """Eight-sided, a net round it, on struts down to `foot(x, z)`, the nearest thing under it that holds."""
    hx, hz, rad = at
    lm.cylinder(rad, 0.4, hx, y - 0.2, hz, "hullDeck", n=16)
    lm.cylinder(rad * 0.5, 0.012, hx, y + 0.006, hz, "rail", n=28)
    lm.cylinder(rad * 0.45, 0.014, hx, y + 0.02, hz, "hullDeck", n=28)
    for dx in (-1.3, 1.3):
        lm.slab(hx + dx - 0.35, hx + dx + 0.35, y, y + 0.05, hz - 2.4, hz + 2.4, "whitePlain")
    lm.slab(hx - 1.0, hx + 1.0, y, y + 0.05, hz - 0.35, hz + 0.35, "whitePlain")
    edge = [(hx + math.cos(a) * rad, hz + math.sin(a) * rad) for a in (math.pi * (k + 0.5) / 8 for k in range(17))]
    net = [(hx + (x - hx) * 1.12, hz + (z - hz) * 1.12) for x, z in edge]
    for k in range(16):
        lm.poly([(edge[k][0], y - 0.1, edge[k][1]), (net[k][0], y + 0.12, net[k][1]), (net[k + 1][0], y + 0.12, net[k + 1][1]), (edge[k + 1][0], y - 0.1, edge[k + 1][1])], "grating")
        if k % 2 == 0:
            inner = foot(hx + (edge[k][0] - hx) * 0.55, hz + (edge[k][1] - hz) * 0.55)
            vl.sweep(prof_square(0.22), (edge[k][0], y - 0.4, edge[k][1]), inner, "steel", segments=2)


def crane(r: Rig, lm: Builder, vl: Builder, x: float, z: float, aim: tuple[float, float, float]) -> None:
    """A pedestal crane: the column, the cab and winch house, and a lattice boom held by its lines."""
    g = r.ground
    y = g + PEDESTAL_M
    lm.cylinder(1.25, PEDESTAL_M, x, g + PEDESTAL_M / 2, z, "whitePlain", n=20)
    lm.cylinder(1.9, 0.5, x, y + 0.25, z, "steelDark", n=20)
    n = math.sqrt(sum(a * a for a in aim))
    ux, uy, uz = (a / n for a in aim)
    flat = math.hypot(ux, uz)
    fx, fz = ux / flat, uz / flat  # the way the boom faces, along the deck
    sx, sz = -fz, fx  # and across it
    turn = math.atan2(fx, fz)
    lm.box(3.0, 2.6, 4.6, x - fx * 1.2, y + 1.8, z - fz * 1.2, "rail", rot_y=turn)
    lm.box(1.3, 2.0, 1.7, x + sx * 2.2 + fx * 1.2, y + 1.6, z + sz * 2.2 + fz * 1.2, "whitePlain", rot_y=turn)
    lm.box(1.34, 0.9, 1.3, x + sx * 2.2 + fx * 1.5, y + 2.0, z + sz * 2.2 + fz * 1.5, "glass", rot_y=turn)
    # The A-frame the boom's lines run over.
    peak = (x - fx * 1.6, y + 8.0, z - fz * 1.6)
    for s in (-1.1, 1.1):
        for back in (1.0, -3.0):
            vl.sweep(prof_square(0.2), (x + sx * s + fx * back, y + 3.0, z + sz * s + fz * back), peak, "rail", segments=2)
    # The boom: four chords drawn in to the ends, braced on each side.
    foot = (x + fx * 1.8, y + 1.2, z + fz * 1.8)
    vx, vy, vz = -fx * uy, flat, -fz * uy  # square to the boom, upward

    def at(t: float, s: float, v: float) -> tuple[float, float, float]:
        half = 0.72 * min(1.0, 0.3 + t * 6, 0.3 + (1 - t) * 4)
        d = t * BOOM_M
        return (foot[0] + ux * d + sx * s * half + vx * v * half, foot[1] + uy * d + vy * v * half, foot[2] + uz * d + sz * s * half + vz * v * half)

    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    bays = 12
    for k in range(bays):
        t0, t1 = k / bays, (k + 1) / bays
        for i, c in enumerate(corners):
            vl.sweep(prof_square(0.13), at(t0, *c), at(t1, *c), "rail", segments=1, caps=False)
            e = corners[(i + 1) % 4]
            a, b = (c, e) if k % 2 else (e, c)
            vl.sweep(prof_square(0.07), at(t0, *a), at(t1, *b), "rail", segments=1, caps=False)
    tip = at(1.0, 0, 0)
    for s in (-0.4, 0.4):
        vl.pipe((peak[0] + sx * s, peak[1], peak[2] + sz * s), at(0.96, s, 1), 0.03, "dark", n=4, segments=6, caps=False)
    # The hook block hangs from the tip, clear of the deck.
    drop = min(tip[1] - (g + 9.0), 12.0)
    vl.pipe(tip, (tip[0], tip[1] - drop, tip[2]), 0.03, "dark", n=4, segments=3, caps=False)
    lm.box(0.5, 0.9, 0.5, tip[0], tip[1] - drop - 0.4, tip[2], "red")


def lifeboat(r: Rig, lm: Builder, vl: Builder, side: int, z: float, half: float = X1) -> None:
    """An enclosed lifeboat hung outboard on its davits (side -1 left, 1 right) from a deck `half` wide each way."""
    g = r.ground
    edge = side * half
    x = edge + side * 2.0
    y = g + 2.4
    lm.vessel(1.35, 7.6, x, y, z, "orange", axis="z", n=14)
    lm.slab(x - 1.42, x + 1.42, y - 0.1, y + 0.08, z - 3.0, z + 3.0, "whitePlain")
    lm.box(1.3, 0.8, 1.6, x, y + 1.4, z + 1.9, "orange")
    lm.box(1.34, 0.35, 1.2, x, y + 1.5, z + 2.12, "glass")
    for dz in (-2.6, 2.6):
        vl.sweep(prof_square(0.24), (edge - side * 0.6, g, z + dz), (edge - side * 0.2, y + 2.6, z + dz), "whitePlain", segments=2)
        vl.sweep(prof_square(0.24), (edge - side * 0.2, y + 2.6, z + dz), (x, y + 3.1, z + dz), "whitePlain", segments=2)
        vl.pipe((x, y + 3.1, z + dz), (x, y + 1.2, z + dz), 0.03, "dark", n=4, segments=1, caps=False)


def pipe_deck(r: Rig, lm: Builder, vl: Builder) -> None:
    """Casing and riser laid out in bays left of the catwalk, and the boxes and baskets the supply boat brings."""
    g = r.ground
    for bay, (x, size, count, mat) in enumerate(((-9.4, 0.17, 9, "pipe"), (-14.0, 0.25, 6, "collar"), (-19.0, 0.36, 5, "whitePlain"))):
        for z in (-42.0, -35.5, -29.0):
            lm.box(count * size * 2 + 0.7, 0.35, 0.3, x, g + 0.18, z, "steel")
            for s in (-1, 1):
                lm.box(0.16, 1.7, 0.2, x + s * (count * size + 0.25), g + 0.9, z, "orange")
        for row in range(3 - (bay == 2)):
            for k in range(count - row):
                px = x + (k - (count - row - 1) / 2) * size * 2.02
                vl.pipe((px, g + 0.36 + size * (1 + row * 1.76), -43.5), (px, g + 0.36 + size * (1 + row * 1.76), -27.5), size, mat, n=7, segments=2)
    # Containers and open baskets.
    containers(lm, g, ((9.6, -31.0, 0, "blue"), (9.6, -37.4, 0, "orange"), (9.6, -31.0, 1, "whitePlain"), (12.6, -31.0, 0, "red"), (35.4, 20.0, 0, "blue"), (35.4, 27.0, 0, "tank"), (-34.6, 29.0, 0, "orange")))


def containers(lm: Builder, g: float, items) -> None:
    """Containers along the deck: x, z, how many up the stack, paint."""
    for x, z, y, mat in items:
        lm.box(2.44, 2.5, 6.0, x, g + 1.3 + y * 2.55, z, mat)
        for dz in (-2.95, 2.95):
            lm.box(2.5, 2.56, 0.12, x, g + 1.3 + y * 2.55, z + dz, "steelDark")


def burner_boom(r: Rig, lm: Builder, vl: Builder) -> None:
    """The flare boom: a three-sided lattice out over the water ahead, its line inside it and the burner at the end."""
    g = r.ground
    fx, fz = r.s["flare"]
    line = [(-8.5, g + 0.8, 8.4), (-8.0, g + 0.3, 11.0), (-37.0, g + 0.3, 11.0), (-37.0, g + 0.3, -54.5), (fx, g + 0.3, -54.5)]
    boom(lm, vl, g, (fx, g + 1.2, Z0 + 0.5), (fx, g + 9.6, fz + 0.6), (fx, fz), (fx, Z0 + 1.5), 9, line)


def boom(lm: Builder, vl: Builder, g: float, root, tip, burner, post, bays: int, line) -> None:
    """A burner boom from `root` out to `tip`, straight ahead or straight to one side, held from a king post at `post` (x, z); `line` is its pipe's way over the deck."""
    fx, fz = burner
    ahead = root[0] == tip[0]

    def at(t: float, c: int) -> tuple[float, float, float]:
        k = 1 - 0.65 * t
        across, dy = ((0.0, 1.5), (-1.1, 0.0), (1.1, 0.0))[c]
        return tuple(root[i] + (tip[i] - root[i]) * t + (across * k if ahead else 0, dy * k, 0 if ahead else across * k)[i] for i in range(3))

    for k in range(bays):
        for c in range(3):
            a, b = c, (c + 1) % 3
            vl.sweep(prof_square(0.12), at(k / bays, c), at((k + 1) / bays, c), "rail", segments=1, caps=False)
            vl.sweep(prof_square(0.07), at(k / bays, a if k % 2 else b), at((k + 1) / bays, b if k % 2 else a), "rail", segments=1, caps=False)
    vl.path([*line, root, tip, (fx, g + 10.2, fz)], 0.1, "steel", n=6)
    lm.cylinder(0.35, 0.8, fx, g + 10.3, fz, "steelDark")
    # Its lines back to a king post on the deck.
    lm.cylinder(0.25, 14.0, post[0], g + 7.0, post[1], "steelDark")
    for t in (0.55, 1.0):
        vl.pipe((post[0], g + 14.0, post[1]), at(t, 0), 0.025, "dark", n=4, segments=3, caps=False)


def build(r: Rig, lm: Builder, vl: Builder) -> None:
    deck(r, lm, vl)
    accommodation(r, lm, vl)
    for x, z, aim in CRANES:
        crane(r, lm, vl, x, z, aim)
    for side, z in ((-1, 2.0), (-1, 13.0), (-1, 24.0), (1, -34.0), (1, -20.0)):
        lifeboat(r, lm, vl, side, z)
    pipe_deck(r, lm, vl)
    burner_boom(r, lm, vl)


def heli_lamps(b: Builder, at: tuple[float, float, float], y: float) -> None:
    hx, hz, rad = at
    for k in range(16):
        a = math.pi * k / 8
        b.box(0.22, 0.16, 0.22, hx + math.cos(a) * (rad - 0.4), y + 0.08, hz + math.sin(a) * (rad - 0.4), "lamp")


def lamps(r: Rig, b: Builder) -> None:
    """The accommodation's windows, and the lights round the helideck and on the cranes."""
    g = r.ground
    x0, x1, z0, z1 = HOUSE
    for k in range(STOREYS):
        y = g + k * STOREY_M + 1.65
        for i in range(8):
            # Some of the night shift's cabins are dark.
            if (i * 5 + k * 3) % 7 != 0:
                b.box(1.0, 0.8, 0.03, x0 + 5.4 + i * 2.0, y, z1 + 0.03, "window")
            if (i * 3 + k * 5) % 8 > 2:
                b.box(1.0, 0.8, 0.03, x0 + 3.0 + i * 2.2, y, z0 - 0.02, "window")
        for i in range(5):
            if (i * 3 + k * 2) % 5 != 0:
                b.box(0.03, 0.8, 1.0, x0 - 0.02, y, z0 + 2.0 + i * 2.5, "window")
            if (i * 2 + k * 3) % 5 != 1:
                b.box(0.03, 0.8, 1.0, x1 + 0.02, y, z0 + 2.0 + i * 2.5, "window")
    heli_lamps(b, HELI, heli_y(r))
    crane_lamps(b, g, CRANES)


def crane_lamps(b: Builder, g: float, cranes) -> None:
    for x, z, _aim in cranes:
        for s in (-1.2, 1.2):
            b.box(0.5, 0.3, 0.3, x + s, g + PEDESTAL_M - 0.6, z + 1.4, "lamp")


def night_lights(r: Rig, light, P) -> list:
    """Floods for the night bake: down the crane columns, along the accommodation's walkways, over the helideck."""
    g = r.ground
    x0, x1, _z0, z1 = HOUSE
    out = []
    for i, (x, z, _aim) in enumerate(CRANES):
        out.append(light(f"crane{i}", "SPOT", 14000, 2600, P(x, g + PEDESTAL_M - 1.0, z + 1.6), P(x * 0.5, g, z + 10.0), spot_deg=110))
    for k in range(STOREYS):
        for x in (x0 + 4.0, x1 - 4.0):
            out.append(light(f"walk{k}{x}", "POINT", 40, 3000, P(x, g + (k + 1) * STOREY_M - 0.4, z1 + 0.9), None))
    out.append(light("heli", "POINT", 700, 3600, P(HELI[0], heli_y(r) + 3.0, HELI[1]), None))
    out.append(light("aft", "SPOT", 12000, 2600, P(-34.0, g + 9.0, 34.0), P(-20.0, g, 16.0), spot_deg=110))
    return out
